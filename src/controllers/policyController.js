
const User = require("../models/User");
const Policy = require("../models/Policy");

// =====================================
// 1. SEARCH POLICIES USING USERNAME
// =====================================
exports.searchPoliciesByUsername = async (req, res) => {
    try {
        const { username } = req.query;

        if (!username || !username.trim()) {
            return res.status(400).json({
                success: false,
                message: "Username is required"
            });
        }

        // Find user by first name
        const users = await User.find({
            firstName: {
                $regex: username.trim(),
                $options: "i"
            }
        }).select("_id firstName email");

        if (!users.length) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const userIds = users.map(user => user._id);

        // Find policies belonging to these users
        const policies = await Policy.find({
            userId: { $in: userIds }
        })
            .populate("userId", "firstName email")
            .populate("agentId", "agentName")
            .populate("accountId", "accountName")
            .populate("lobId", "categoryName")
            .populate("carrierId", "companyName")
            .lean();

        return res.status(200).json({
            success: true,
            message: "Policies fetched successfully",
            totalUsers: users.length,
            totalPolicies: policies.length,
            data: policies
        });

    } catch (error) {
        console.error("Search policies error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// =====================================
// 2. AGGREGATE POLICIES BY EACH USER
// =====================================
exports.getAggregatedPoliciesByUser = async (req, res) => {
    try {

        const result = await Policy.aggregate([
            // Join User collection
            {
                $lookup: {
                    from: "users",
                    localField: "userId",
                    foreignField: "_id",
                    as: "user"
                }
            },

            // Convert user array into object
            {
                $unwind: "$user"
            },

            // Group policies by user
            {
                $group: {
                    _id: "$user._id",

                    firstName: {
                        $first: "$user.firstName"
                    },

                    email: {
                        $first: "$user.email"
                    },

                    totalPolicies: {
                        $sum: 1
                    },

                    totalPremium: {
                        $sum: {
                            $ifNull: ["$premiumAmount", 0]
                        }
                    },

                    policies: {
                        $push: {
                            policyNumber: "$policyNumber",
                            policyType: "$policyType",
                            policyStartDate: "$policyStartDate",
                            policyEndDate: "$policyEndDate",
                            premiumAmount: "$premiumAmount"
                        }
                    }
                }
            },

            // Format response
            {
                $project: {
                    _id: 0,
                    userId: "$_id",
                    firstName: 1,
                    email: 1,
                    totalPolicies: 1,
                    totalPremium: 1,
                    policies: 1
                }
            },

            // Sort by username
            {
                $sort: {
                    firstName: 1
                }
            }
        ]);

        return res.status(200).json({
            success: true,
            message: "Aggregated policies fetched successfully",
            totalUsers: result.length,
            data: result
        });

    } catch (error) {
        console.error("Aggregate policies error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};
