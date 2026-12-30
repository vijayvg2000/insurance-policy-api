
const os = require("os");
const { exec } = require("child_process");
const { promisify } = require("util");

const execAsync = promisify(exec);

const CPU_THRESHOLD = 70;
const CHECK_INTERVAL = 5000;

let previousCpuUsage = process.cpuUsage();
let previousTime = process.hrtime.bigint();
let restartTriggered = false;

const getCpuUsage = () => {
    const currentCpuUsage = process.cpuUsage();
    const currentTime = process.hrtime.bigint();

    const cpuTime =
        (currentCpuUsage.user - previousCpuUsage.user) +
        (currentCpuUsage.system - previousCpuUsage.system);

    const elapsedTime = Number(currentTime - previousTime) / 1000;

    previousCpuUsage = currentCpuUsage;
    previousTime = currentTime;

    const cpuCount = os.cpus().length;

    // Percentage of total machine CPU capacity
    const cpuPercentage =
        (cpuTime / (elapsedTime * cpuCount)) * 100;

    return Number(cpuPercentage.toFixed(2));
};

const restartServer = async () => {
    if (restartTriggered) return;

    restartTriggered = true;

    console.log("CPU threshold reached. Restarting server...");

    try {
        const processName = process.env.PM2_APP_NAME;

        if (!processName) {
            throw new Error("PM2_APP_NAME is not configured");
        }

        await execAsync(
            `pm2 restart ${processName}`
        );

    } catch (error) {
        console.error("Restart failed:", error.message);
        restartTriggered = false;
    }
};

const startCpuMonitor = () => {
    console.log("CPU monitoring started...");

    setInterval(async () => {
        const cpuUsage = getCpuUsage();

        console.log(`Node.js CPU Usage: ${cpuUsage}%`);

        if (cpuUsage >= CPU_THRESHOLD) {
            await restartServer();
        }

    }, CHECK_INTERVAL);
};

module.exports = startCpuMonitor;
