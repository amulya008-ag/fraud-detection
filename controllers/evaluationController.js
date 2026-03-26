const Transaction = require("../models/Transaction");

exports.getFraudMetrics = async (req, res, next) => {
  try {
    const transactions = await Transaction.find();

    let TP = 0;
    let FP = 0;
    let TN = 0;
    let FN = 0;

    transactions.forEach(tx => {
      const predictedFraud = tx.decision === "flagged" || tx.decision === "blocked";
      const actualFraud = tx.isFraud;

      if (predictedFraud && actualFraud) TP++;
      else if (predictedFraud && !actualFraud) FP++;
      else if (!predictedFraud && !actualFraud) TN++;
      else if (!predictedFraud && actualFraud) FN++;
    });

    const total = TP + FP + TN + FN;

    const accuracy = total ? ((TP + TN) / total) : 0;
    const precision = (TP + FP) ? (TP / (TP + FP)) : 0;
    const recall = (TP + FN) ? (TP / (TP + FN)) : 0;
    const f1Score = (precision + recall)
      ? (2 * precision * recall) / (precision + recall)
      : 0;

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