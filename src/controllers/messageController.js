
const { redisClient } = require("../config/redis");

exports.scheduleMessage = async (req, res) => {
    try {
        const { message, day, time } = req.body;

        if (!message || !day || !time) {
            return res.status(400).json({
                success: false,
                message: "Message, day and time are required"
            });
        }

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid date or time format"
            });
        }

        const [year, month, date] = day.split("-").map(Number);
        const [hours, minutes] = time.split(":").map(Number);

        // Convert IST to UTC
        const scheduledAt = new Date(
            Date.UTC(year, month - 1, date, hours - 5, minutes - 30)
        );

        if (
            scheduledAt.getUTCFullYear() !== year ||
            scheduledAt.getUTCMonth() !== month - 1 ||
            scheduledAt.getUTCDate() !== date ||
            scheduledAt <= new Date()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid future date and time"
            });
        }

        const jobId = require("crypto").randomUUID();

        const job = {
            jobId,
            message: message.trim(),
            scheduledAt: scheduledAt.toISOString()
        };

        // Store scheduled message in Redis
        await redisClient.zAdd("scheduled_messages", {
            score: scheduledAt.getTime(),
            value: JSON.stringify(job)
        });

        return res.status(201).json({
            success: true,
            message: "Message scheduled successfully",
            data: job
        });

    } catch (error) {
        console.error("Schedule error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to schedule message"
        });
    }
};
