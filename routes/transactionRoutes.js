const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { securityGateway } = require("../middleware/securityGateway");

const {
  addMoney,
  transferMoney,
  getTransactions,
  getBalance,
  getFraudMetrics
} = require("../controllers/transactionController");

router.post("/add-money", authMiddleware, addMoney);

router.post(
  "/transfer",
  authMiddleware,
  securityGateway,
  transferMoney
);

router.get("/balance", authMiddleware, getBalance);
router.get("/", authMiddleware, getTransactions);
router.get("/fraud-metrics", authMiddleware, getFraudMetrics);

module.exports = router