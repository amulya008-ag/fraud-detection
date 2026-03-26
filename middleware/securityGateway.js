const redisClient = require("../config/redis");
const Transaction = require("../models/Transaction");

// Simple helper: calculate average of last N numbers
const average = (arr) => {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
};

exports.securityGateway = async (req, res, next) => {
  try {
    const { amount } = req.body;
    const userId = req.user.userId;

    let riskScore = 0;
    let anomalyScore = 0;
    let ruleTriggered = [];
    let decision = "allowed";

    // ================= RULE 1 — Large Amount =================
    if (amount > 5000) {
      riskScore += 30;
      ruleTriggered.push("High transaction amount");
    }

    // ================= RULE 2 — Velocity Check =================
const velocityKey = `velocity:${userId}`;
const currentVelocity = await redisClient.incr(velocityKey);

// 60 second sliding window
if (currentVelocity === 1) {
  await redisClient.expire(velocityKey, 60);
}

// Add velocity risk
if (currentVelocity > 2) {
  riskScore += 20;
  ruleTriggered.push("High transaction velocity");
}


// ================= DECISION LOGIC =================

// 🚨 HARD BLOCK: cascading transactions
if (currentVelocity > 3) {
  decision = "blocked";
  riskScore += 50;
  ruleTriggered.push("Cascading rapid transactions detected");
}

// 🚨 BLOCK if total risk too high
else if (riskScore >= 50) {
  decision = "blocked";
}

// ⚠ FLAG if moderate risk
else if (riskScore >= 30) {
  decision = "flagged";
}

    // ================= RULE 3 — Behavioral Deviation =================
    const historyKey = `history:${userId}`;

    let history = await redisClient.get(historyKey);
    history = history ? JSON.parse(history) : [];

    const avgAmount = average(history);

    if (avgAmount > 0 && amount > avgAmount * 5) {
      anomalyScore += 25;
      riskScore += 25;
      ruleTriggered.push("Amount deviation anomaly");
    }

    // Update history (store last 5 amounts)
    history.push(amount);
    if (history.length > 5) history.shift();

    await redisClient.set(historyKey, JSON.stringify(history));

    // ================= DECISION LOGIC =================
    if (riskScore > 70) {
      decision = "blocked";
    } else if (riskScore > 40) {
      decision = "flagged";
    }

    // ================= FRAUD LABEL SIMULATION =================
    let isFraud = false;

    if (
      amount > 8000 ||
      currentVelocity > 4 ||
      (avgAmount > 0 && amount > avgAmount * 6)
    ) {
      isFraud = true;
    }

    // Attach to request for controller to save
    req.riskData = {
      riskScore,
      anomalyScore,
      ruleTriggered: ruleTriggered.join(", "),
      decision,
      isFraud
    };

    // If blocked → stop here
    if (decision === "blocked") {
      return res.status(403).json({
        message: "Transaction blocked due to high risk",
        riskScore,
        reasons: ruleTriggered
      });
    }

    next();

  } catch (error) {
    next(error);
  }
};