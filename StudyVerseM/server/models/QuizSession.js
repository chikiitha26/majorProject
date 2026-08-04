const mongoose = require("mongoose");

const answerSchema = new mongoose.Schema({
  question: String,
  options: [String],
  correctAnswer: String,
  userAnswer: String,
  correct: Boolean,
  explanation: String,
  topic: String,
});

const quizSessionSchema = new mongoose.Schema(
  {
    title: String,

    pdf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PDF",
    },

    difficulty: String,

    questionType: String,

    score: Number,

    total: Number,

    percentage: Number,

    timeTaken: Number,

    answers: [answerSchema],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("QuizSession", quizSessionSchema);