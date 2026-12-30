const { parentPort, workerData } = require("worker_threads");
const path = require("path");
const fs = require("fs");
const csv = require("csv-parser");
const ExcelJS = require("exceljs");

const BATCH_SIZE = 100;

const normalizeText = (value) => {
    if (value === undefined || value === null) return "";
    if (typeof value === "object" && value.text) return String(value.text).trim();
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value).trim().replace(/\s+/g, " ");
};

const normalizeHeader = (value) => normalizeText(value).replace(/^\uFEFF/, "").toLowerCase();

const normalizeRow = (row) => {
    const get = (key) => normalizeText(row[key]);

    return {
        agent: get("agent"),
        userType: get("usertype"),
        policyNumber: get("policy_number"),
        policyStartDate: get("policy_start_date"),
        policyEndDate: get("policy_end_date"),
        companyName: get("company_name"),
        categoryName: get("category_name"),
        accountName: get("account_name"),
        firstName: get("firstname"),
        dob: get("dob"),
        address: get("address"),
        phone: get("phone"),
        state: get("state"),
        zipCode: get("zip"),
        email: get("email"),
        gender: get("gender"),
        premiumAmount: get("premium_amount"),
        policyType: get("policy_type"),
        policyMode: get("policy_mode"),
        producer: get("producer"),
        csr: get("csr")
    };
};

const validateRow = (row, rowNumber) => {
    const errors = [];

    if (!row.policyNumber) errors.push("Policy number is missing");
    if (!row.firstName) errors.push("First name is missing");
    if (!row.companyName) errors.push("Carrier company name is missing");
    if (!row.categoryName) errors.push("Policy category is missing");

    const start = new Date(row.policyStartDate);
    const end = new Date(row.policyEndDate);

    if (!row.policyStartDate || Number.isNaN(start.getTime())) {
        errors.push("Invalid policy start date");
    }
    if (!row.policyEndDate || Number.isNaN(end.getTime())) {
        errors.push("Invalid policy end date");
    }
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end < start) {
        errors.push("Policy end date cannot be earlier than start date");
    }
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
        errors.push("Invalid email");
    }

    return errors.length ? { rowNumber, policyNumber: row.policyNumber || null, errors } : null;
};

const parseCSV = (filePath) => new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
        .pipe(csv({ mapHeaders: ({ header }) => normalizeHeader(header) }))
        .on("data", row => rows.push(row))
        .on("end", () => resolve(rows))
        .on("error", reject);
});

const parseExcel = async (filePath) => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new Error("Excel file has no worksheet");

    const headers = [];
    worksheet.getRow(1).eachCell((cell, colNumber) => {
        headers[colNumber] = normalizeHeader(cell.text || cell.value);
    });

    const rows = [];
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const data = {};
        row.eachCell((cell, colNumber) => {
            const header = headers[colNumber];
            if (header) data[header] = cell.value instanceof Date
                ? cell.value.toISOString().slice(0, 10)
                : (cell.text || cell.value);
        });
        rows.push(data);
    });

    return rows;
};

async function run() {
    const { filePath, fileType } = workerData;

    if (!fs.existsSync(filePath)) throw new Error("Uploaded file not found");

    const rows = fileType === ".csv"
        ? await parseCSV(filePath)
        : await parseExcel(filePath);

    if (![".csv", ".xlsx"].includes(fileType)) {
        throw new Error("Unsupported file format");
    }

    let batch = [];
    let validRows = 0;
    let invalidRows = 0;
    const errors = [];

    for (let index = 0; index < rows.length; index++) {
        const normalized = normalizeRow(rows[index]);
        const validationError = validateRow(normalized, index + 2);

        if (validationError) {
            invalidRows++;
            if (errors.length < 200) errors.push(validationError);
            continue;
        }

        validRows++;
        batch.push(normalized);

        if (batch.length === BATCH_SIZE) {
            parentPort.postMessage({ type: "batch", rows: batch });
            batch = [];
        }
    }

    if (batch.length) {
        parentPort.postMessage({ type: "batch", rows: batch });
    }

    parentPort.postMessage({
        type: "completed",
        summary: {
            totalRows: rows.length,
            validRows,
            invalidRows,
            errors,
            errorsTruncated: invalidRows > errors.length
        }
    });
}

run().catch(error => {
    parentPort.postMessage({ type: "error", message: error.message });
});
