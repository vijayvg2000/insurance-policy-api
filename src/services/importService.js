
const mongoose = require("mongoose");

const Agent = require("../models/Agent");
const User = require("../models/User");
const UserAccount = require("../models/UserAccount");
const LOB = require("../models/LOB");
const Carrier = require("../models/Carrier");
const Policy = require("../models/Policy");

const { parseDate, parseNumber } = require("../utils/normalize");

// Get unique values directly from CSV
const uniqueValues = (rows, sourceField) => {
    const values = new Set();

    for (const row of rows) {
        const name = row[sourceField]?.trim();

        if (name) {
            values.add(name);
        }
    }

    return [...values];
};

// Insert or update master collections
const upsertNamedCollection = async (
    Model,
    rows,
    sourceField,
    modelField,
    session
) => {
    const values = uniqueValues(rows, sourceField);

    if (!values.length) return;

    await Model.bulkWrite(
        values.map(name => ({
            updateOne: {
                filter: {
                    [modelField]: name
                },
                update: {
                    $setOnInsert: {
                        [modelField]: name
                    }
                },
                upsert: true
            }
        })),
        {
            ordered: false,
            session
        }
    );
};

// Fetch master collection IDs
const fetchNamedMap = async (
    Model,
    rows,
    sourceField,
    modelField,
    session
) => {
    const keys = uniqueValues(rows, sourceField);

    if (!keys.length) return new Map();

    const docs = await Model.find({
        [modelField]: { $in: keys }
    })
        .select(`_id ${modelField}`)
        .session(session)
        .lean();

    return new Map(
        docs.map(doc => [
            doc[modelField],
            doc._id
        ])
    );
};

// Main import function with MongoDB transaction
const importBatch = async rows => {

    if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error("No records found to import");
    }

    const session = await mongoose.startSession();

    try {
        let result;

        await session.withTransaction(async () => {

            // 1. Insert master collections

            await upsertNamedCollection(
                Agent,
                rows,
                "agent",
                "agentName",
                session
            );

            await upsertNamedCollection(
                UserAccount,
                rows,
                "accountName",
                "accountName",
                session
            );

            await upsertNamedCollection(
                LOB,
                rows,
                "categoryName",
                "categoryName",
                session
            );

            await upsertNamedCollection(
                Carrier,
                rows,
                "companyName",
                "companyName",
                session
            );

            // 2. Prepare unique users using email

            const usersByEmail = new Map();

            for (const row of rows) {
                const email = row.email?.trim().toLowerCase();

                if (!email) {
                    throw new Error(
                        `Email is missing for user: ${row.firstName || "Unknown"}`
                    );
                }

                if (!usersByEmail.has(email)) {
                    usersByEmail.set(email, row);
                }
            }

            // 3. Insert or update users using email

            const userOperations = [
                ...usersByEmail.entries()
            ].map(([email, row]) => ({
                updateOne: {
                    filter: { email },
                    update: {
                        $set: {
                            firstName: row.firstName?.trim() || null,
                            dob: parseDate(row.dob),
                            address: row.address || null,
                            phone: row.phone || null,
                            state: row.state || null,
                            zipCode: row.zipCode || null,
                            email,
                            gender: row.gender || null,
                            userType: row.userType || null
                        }
                    },
                    upsert: true
                }
            }));

            if (userOperations.length) {
                await User.bulkWrite(userOperations, {
                    ordered: false,
                    session
                });
            }

            // 4. Fetch master collection IDs

            const [
                agentMap,
                accountMap,
                lobMap,
                carrierMap
            ] = await Promise.all([
                fetchNamedMap(
                    Agent,
                    rows,
                    "agent",
                    "agentName",
                    session
                ),

                fetchNamedMap(
                    UserAccount,
                    rows,
                    "accountName",
                    "accountName",
                    session
                ),

                fetchNamedMap(
                    LOB,
                    rows,
                    "categoryName",
                    "categoryName",
                    session
                ),

                fetchNamedMap(
                    Carrier,
                    rows,
                    "companyName",
                    "companyName",
                    session
                )
            ]);

            // 5. Fetch users and map email to MongoDB ObjectId

            const emails = [...usersByEmail.keys()];

            const users = await User.find({
                email: { $in: emails }
            })
                .select("_id email")
                .session(session)
                .lean();

            const userMap = new Map(
                users.map(user => [
                    user.email,
                    user._id
                ])
            );

            // 6. Prepare policies

            const policyOperations = rows.map(row => {

                const policyNumber = row.policyNumber?.trim();
                const email = row.email.trim().toLowerCase();

                if (!policyNumber) {
                    throw new Error("Policy number is missing");
                }

                const userId = userMap.get(email);

                const lobId = lobMap.get(
                    row.categoryName?.trim()
                );

                const carrierId = carrierMap.get(
                    row.companyName?.trim()
                );

                if (!userId || !lobId || !carrierId) {
                    throw new Error(
                        `Missing relationship for policy ${policyNumber}. ` +
                        `User: ${!!userId}, ` +
                        `LOB: ${!!lobId}, ` +
                        `Carrier: ${!!carrierId}`
                    );
                }

                return {
                    updateOne: {
                        filter: {
                            policyNumber
                        },
                        update: {
                            $set: {
                                policyStartDate: parseDate(
                                    row.policyStartDate
                                ),

                                policyEndDate: parseDate(
                                    row.policyEndDate
                                ),

                                // Store MongoDB User ObjectId
                                userId,

                                agentId:
                                    agentMap.get(
                                        row.agent?.trim()
                                    ) || null,

                                accountId:
                                    accountMap.get(
                                        row.accountName?.trim()
                                    ) || null,

                                lobId,
                                carrierId,

                                premiumAmount: parseNumber(
                                    row.premiumAmount
                                ),

                                policyType: row.policyType || null,
                                policyMode: row.policyMode || null,
                                producer: row.producer || null,
                                csr: row.csr || null
                            }
                        },
                        upsert: true
                    }
                };
            });

            // 7. Insert or update policies

            if (policyOperations.length) {
                await Policy.bulkWrite(
                    policyOperations,
                    {
                        ordered: false,
                        session
                    }
                );
            }

            // Transaction completed successfully
            result = {
                success: true,
                processed: rows.length,
                usersProcessed: usersByEmail.size,
                policiesProcessed: policyOperations.length,
                message: "Import batch completed successfully"
            };
        });

        return result;

    } catch (error) {

        console.error(
            "Import transaction failed:",
            error.message
        );

        // withTransaction aborts the failed transaction.
        throw error;

    } finally {

        await session.endSession();

    }
};

module.exports = importBatch;
