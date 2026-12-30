const fs = require("fs/promises");
const path = require("path");
const runImportWorker = require("../services/workerService");
const importBatch = require("../services/importService");

exports.uploadFile = async (req, res, next) => {
    const filePath = req.file?.path;

    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload a CSV or XLSX file using form-data field 'file'"
            });
        }

        const fileType = path.extname(req.file.originalname).toLowerCase();
        if (![".csv", ".xlsx"].includes(fileType)) {
            return res.status(400).json({
                success: false,
                message: "Only CSV and XLSX files are supported"
            });
        }

        const summary = await runImportWorker(
            filePath,
            fileType,
            async rows => importBatch(rows)
        );

        return res.status(200).json({
            success: true,
            message: "File processing completed",
            data: summary
        });
    } catch (error) {
        next(error);
    } finally {
        if (filePath) {
            await fs.unlink(filePath).catch(() => {});
        }
    }
};
