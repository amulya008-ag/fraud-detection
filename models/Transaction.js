const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    type: {
      type: String,
      enum: ["credit", "debit"],
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    description: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: ["completed", "failed"],
      default: "completed"
    },

    // 🔥 RESEARCH FIELDS
    riskScore: {
      type: Number,
      default: 0
    },
    anomalyScore: {
      type: Number,
      default: 0
    },
    ruleTriggered: {
      type: String,
      default: null
    },
    decision: {
      type: String,
      enum: ["allowed", "blocked", "flagged"],
      default: "allowed"
    },
    isFraud: {
      type: Boolean,
      default: false
    }

  },
  { timestamps: true }
);

module.exports = mongoose.model("Transaction", transactionSchema);