const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const pdfRoutes = require("./routes/pdfRoutes");
const summaryRoutes = require("./routes/summaryRoutes");
const quizRoutes = require("./routes/quizRoutes");
//const flashcardRoutes = require("./routes/flashcardRoutes");
//const tutorRoutes = require("./routes/tutorRoutes");
//const interviewRoutes = require("./routes/interviewRoutes");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

// Routes
app.use("/api/pdf", pdfRoutes);
app.use("/api/summary", summaryRoutes);
app.use("/api/quiz", quizRoutes);
//app.use("/api/flashcard", flashcardRoutes);
//app.use("/api/tutor", tutorRoutes);
//app.use("/api/interview", interviewRoutes);

// Home Route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to StudyVerse MERN Backend 🚀",
  });
});

// Health Check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
  });
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

module.exports = app;