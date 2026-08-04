const express = require("express");
const router = express.Router();

router.get("/sessions", (req, res) => {
  res.json([]);
});

router.get("/analytics", (req, res) => {
  res.json({
    totalQuizzes: 0,
    averageScore: 0,
    highestScore: 0,
    totalQuestions: 0,
  });
});

module.exports = router;