const express = require("express");

const router = express.Router();

const {
  getSummary,
} = require("../controllers/summaryController");

router.post("/", getSummary);

module.exports = router;