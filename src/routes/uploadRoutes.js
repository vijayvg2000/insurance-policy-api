const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();
const uploadDir = path.join(process.cwd(), "uploads");

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        cb(null, uniqueName + path.extname(file.originalname).toLowerCase());
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 20 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (![".csv", ".xlsx"].includes(extension)) {
            const error = new Error("Only CSV and XLSX files are allowed");
            error.status = 400;
            return cb(error);
        }
        cb(null, true);
    }
});

const { uploadFile } = require("../controllers/uploadController");

router.post("/", upload.single("file"), uploadFile);

module.exports = router;
