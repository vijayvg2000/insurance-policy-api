const { Worker } = require("worker_threads");
const path = require("path");

const runImportWorker = (filePath, fileType, onBatch) => {
    return new Promise((resolve, reject) => {
        const worker = new Worker(
            path.join(__dirname, "../workers/importWorker.js"),
            { workerData: { filePath, fileType } }
        );

        let queue = Promise.resolve();
        let completedSummary = null;
        let settled = false;

        const fail = (error) => {
            if (settled) return;
            settled = true;
            worker.terminate().catch(() => {});
            reject(error);
        };

        worker.on("message", message => {
            if (message.type === "batch") {
                queue = queue.then(() => onBatch(message.rows));
                queue.catch(fail);
            } else if (message.type === "completed") {
                completedSummary = message.summary;
                queue.then(() => {
                    if (!settled) {
                        settled = true;
                        resolve(completedSummary);
                    }
                }).catch(fail);
            } else if (message.type === "error") {
                fail(new Error(message.message));
            }
        });

        worker.on("error", fail);

        worker.on("exit", code => {
            if (code !== 0 && !settled) {
                fail(new Error(`Worker stopped with exit code ${code}`));
            }
        });
    });
};

module.exports = runImportWorker;
