const User = require("../models/user");
const Transaction = require("../models/Transaction");
const redisClient = require("../config/redis");


// ================= ADD MONEY =================
exports.addMoney = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);

    if (!amount || amount <= 0) {
      res.status(400);
      throw new Error("Invalid amount");
    }

    const user = await User.findById(req.user.userId);
    if (!user) {
      res.status(404);
      throw new Error("User not found");
    }

    user.balance += amount;
    await user.save();

    await redisClient.del(`balance:${user._id}`);

    await Transaction.create({
      user: user._id,
      type: "credit",
      amount,
      description: "Wallet top-up",
      status: "completed",

      // Research fields
      riskScore: 0,
      anomalyScore: 0,
      ruleTriggered: null,
      decision: "allowed",
      isFraud: false
    });

    res.json({
      message: "Money added successfully",
      newBalance: user.balance
    });

  } catch (error) {
    next(error);
  }
};



// ================= TRANSFER MONEY =================
exports.transferMoney = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    const { receiverEmail } = req.body;

    if (!amount || amount <= 0) {
      res.status(400);
      throw new Error("Invalid amount");
    }

    const sender = await User.findById(req.user.userId);
    const receiver = await User.findOne({ email: receiverEmail });

    if (!sender) {
      res.status(404);
      throw new Error("Sender not found");
    }

    if (!receiver) {
      res.status(404);
      throw new Error("Receiver not found");
    }

    if (sender.balance < amount) {
      res.status(400);
      throw new Error("Insufficient balance");
    }

    sender.balance -= amount;
    receiver.balance += amount;

    await sender.save();
    await receiver.save();

    await redisClient.del(`balance:${sender._id}`);
    await redisClient.del(`balance:${receiver._id}`);

    // 🔥 USE FRAUD DATA FROM SECURITY GATEWAY
    await Transaction.create({
      user: sender._id,
      type: "debit",
      amount,
      description: `Transfer to ${receiver.email}`,
      status: "completed",

      riskScore: req.riskData?.riskScore || 0,
      anomalyScore: req.riskData?.anomalyScore || 0,
      ruleTriggered: req.riskData?.ruleTriggered || null,
      decision: req.riskData?.decision || "allowed",
      isFraud: req.riskData?.isFraud || false
    });

    await Transaction.create({
      user: receiver._id,
      type: "credit",
      amount,
      description: `Received from ${sender.email}`,
      status: "completed",

      riskScore: 0,
      anomalyScore: 0,
      ruleTriggered: null,
      decision: "allowed",
      isFraud: false
    });

    res.json({
      message: "Transfer successful",
      senderBalance: sender.balance
    });

  } catch (error) {
    next(error);
  }
};



// ================= GET TRANSACTIONS =================
exports.getTransactions = async (req, res, next) => {
  try {
    const transactions = await Transaction.find({
      user: req.user.userId
    }).sort({ createdAt: -1 });

    res.json(transactions);

  } catch (error) {
    next(error);
  }
};



// ================= GET BALANCE (WITH REDIS CACHE) =================
exports.getBalance = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const cachedBalance = await redisClient.get(`balance:${userId}`);

    if (cachedBalance) {
      return res.json({
        balance: Number(cachedBalance),
        source: "redis"
      });
    }

    const user = await User.findById(userId).select("balance");

    if (!user) {
      res.status(404);
      throw new Error("User not found");
    }

    await redisClient.set(`balance:${userId}`, user.balance, {
      EX: 60
    });

    res.json({
      balance: user.balance,
      source: "mongodb"
    });

  } catch (error) {
    next(error);
  }
};



// ================= FRAUD METRICS =================
exports.getFraudMetrics = async (req, res, next) => {
  try {
    const transactions = await Transaction.find({ type: "debit" });

    let TP = 0;
    let FP = 0;
    let TN = 0;
    let FN = 0;

    transactions.forEach(tx => {
      const predictedFraud =
        tx.decision === "flagged" || tx.decision === "blocked";

      const actualFraud = tx.isFraud;

      if (predictedFraud && actualFraud) TP++;
      else if (predictedFraud && !actualFraud) FP++;
      else if (!predictedFraud && !actualFraud) TN++;
      else if (!predictedFraud && actualFraud) FN++;
    });

    const total = TP + FP + TN + FN;

    const accuracy = total ? (TP + TN) / total : 0;
    const precision = TP + FP ? TP / (TP + FP) : 0;
    const recall = TP + FN ? TP / (TP + FN) : 0;
    const f1Score =
      precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

    res.json({
      totalTransactions: total,
      TP,
      FP,
      TN,
      FN,
      accuracy,
      precision,
      recall,
      f1Score
    });

  } catch (error) {
    next(error);
  }
};