const mongoose = require("mongoose");

const policySchema = new mongoose.Schema({
    policyNumber: { type: String, required: true, unique: true, trim: true },
    policyStartDate: { type: Date, required: true },
    policyEndDate: { type: Date, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", default: null },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: "UserAccount", default: null },
    lobId: { type: mongoose.Schema.Types.ObjectId, ref: "LOB", required: true },
    carrierId: { type: mongoose.Schema.Types.ObjectId, ref: "Carrier", required: true },
    premiumAmount: { type: Number, default: 0 },
    policyType: { type: String, default: null },
    policyMode: { type: String, default: null },
    producer: { type: String, default: null },
    csr: { type: String, default: null }
}, { timestamps: true });

policySchema.index({ userId: 1 });
policySchema.index({ userId: 1, policyStartDate: -1 });
policySchema.index({ carrierId: 1 });
policySchema.index({ lobId: 1 });

module.exports = mongoose.model("Policy", policySchema);
