const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    firstName: { type: String, required: true, trim: true },
    dob: { type: Date, default: null },
    address: { type: String, default: null, trim: true },
    phone: { type: String, default: null, trim: true },
    state: { type: String, default: null, trim: true },
    zipCode: { type: String, default: null, trim: true },
    email: { type: String, required: true,  unique: true, lowercase: true, trim: true },
    gender: { type: String, default: null, trim: true },
    userType: { type: String, default: null, trim: true },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", default: null }
}, { timestamps: true });

userSchema.index(
    { email: 1 },
    {
        unique: true,
        partialFilterExpression: { email: { $type: "string" } }
    }
);

module.exports = mongoose.model("User", userSchema);
