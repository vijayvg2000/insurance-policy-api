require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./src/config/db");
const { connectRedis } = require("./src/config/redis");
const uploadRoutes = require("./src/routes/uploadRoutes");
const policyRoutes = require("./src/routes/policyRoutes");
const messageRoutes = require("./src/routes/messageRoutes");
const startCpuMonitor = require("./src/services/cpuMonitor");
const startScheduler = require("./src/services/schedulerService");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use("/api/upload", uploadRoutes);
app.use("/api/policies", policyRoutes);
app.use("/api/messages", messageRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Insurance Policy API is running"
    });
});

app.use((err, req, res, next) => {
    console.error(err);
    const status = err.status || 500;

    res.status(status).json({
        success: false,
        message: err.message || "Request failed"
    });
});

const startServer = async () => {
    try {
        await connectDB();

        // Connect Redis
        await connectRedis();

        const port = process.env.PORT || 5000;
        app.listen(port, () => {
            console.log(`Server running on port ${port}`);

            startCpuMonitor();
            startScheduler();
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
