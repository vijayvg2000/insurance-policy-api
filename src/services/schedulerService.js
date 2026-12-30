
const cron = require("node-cron");

const { redisClient } = require("../config/redis");
const Message = require("../models/Message");

const startScheduler = () => {
    console.log("Redis message scheduler started");

    cron.schedule("* * * * * *", async () => {
        try {
            const now = Date.now();

            // Get the first due message
            const jobs = await redisClient.zRangeByScore(
                "scheduled_messages",
                0,
                now,
                {
                    LIMIT: {
                        offset: 0,
                        count: 10
                    }
                }
            );

            for (const jobData of jobs) {
                const job = JSON.parse(jobData);

                // Save actual message in MongoDB
                await Message.create({
                    message: job.message,
                    scheduledAt: new Date(job.scheduledAt)
                });

                // Remove processed message from Redis
                await redisClient.zRem(
                    "scheduled_messages",
                    jobData
                );

                console.log("Message inserted:", job.jobId);
            }

        } catch (error) {
            console.error("Scheduler error:", error.message);
        }
    });
};

module.exports = startScheduler;
