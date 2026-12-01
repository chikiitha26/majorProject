import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FaClipboardList,
  FaFilePdf,
  FaMagic,
  FaCheckCircle,
  FaTimesCircle,
  FaRedo,
  FaSave,
  FaBullseye,
  FaEye,
  FaArrowLeft,
  FaStopwatch,
  FaLightbulb,
} from "react-icons/fa";
import { getPDFs, generateQuiz, saveQuizSession } from "../../services/api";
import { cleanQuizQuestion } from "../../utils/cleanText";
import "./Quiz.css";

const QUESTION_COUNTS = [5, 10, 15];
const DIFFICULTIES = [
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Difficult" },
];
const QUESTION_TYPES = [
  { key: "mcq", label: "Multiple Choice" },
  { key: "fill_blank", label: "Fill in the Blank" },
  { key: "both", label: "Both" },
];

export default function Quiz() {
  const [pdfs, setPdfs] = useState([]);
  const [pdfsLoading, setPdfsLoading] = useState(true);
  const [selectedPdfId, setSelectedPdfId] = useState("");

  const [numQuestions, setNumQuestions] = useState(5);
  const [questionType, setQuestionType] = useState("mcq");
  const [difficulty, setDifficulty] = useState("medium");

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [blankAnswer, setBlankAnswer] = useState("");
  const [blankSubmitted, setBlankSubmitted] = useState(false);
  const [breakdown, setBreakdown] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [finished, setFinished] = useState(false);
  const [isRetake, setIsRetake] = useState(false); // true = "incorrect only" retake (not saved)
  const [originalQuestions, setOriginalQuestions] = useState([]);
  const [resultView, setResultView] = useState("insights"); // insights | review

  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | declined | error

  const startTimeRef = useRef(null);
  const [timeTaken, setTimeTaken] = useState(0);

  useEffect(() => {
    loadPDFs();
  }, []);

  async function loadPDFs() {
    setPdfsLoading(true);
    try {
      const data = await getPDFs();
      setPdfs(data);
    } catch (err) {
      console.error(err);
      setError("Failed to load your PDFs. Please refresh and try again.");
    } finally {
      setPdfsLoading(false);
    }
  }

  const selectedPdf = pdfs.find((p) => String(p.id) === String(selectedPdfId));

  function resetQuizState() {
    setQuestions([]);
    setCurrentIndex(0);
    setSelectedOption(null);
    setBlankAnswer("");
    setBlankSubmitted(false);
    setBreakdown([]);
    setFinished(false);
    setError(null);
    setSaveState("idle");
    setIsRetake(false);
    setOriginalQuestions([]);
    setResultView("insights");
  }

  function handleSelectPdf(e) {
    setSelectedPdfId(e.target.value);
    resetQuizState();
  }

  async function handleGenerate() {
    if (!selectedPdf || generating) return;

    resetQuizState();
    setGenerating(true);

    try {
      const result = await generateQuiz(selectedPdf.storage_path, numQuestions, questionType, difficulty);

      if (!result || !Array.isArray(result.quiz) || result.quiz.length === 0) {
        throw new Error("No quiz was returned.");
      }

      const cleaned = result.quiz.map(cleanQuizQuestion);
      setQuestions(cleaned);
      setOriginalQuestions(cleaned);
      startTimeRef.current = Date.now();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to generate a quiz. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  // Retake the whole quiz again (same questions) - this is a full attempt, so it can be saved.
  function handleRetakeQuiz() {
    if (originalQuestions.length === 0) return;

    setQuestions(originalQuestions);
    setCurrentIndex(0);
    setSelectedOption(null);
    setBlankAnswer("");
    setBlankSubmitted(false);
    setBreakdown([]);
    setFinished(false);
    setSaveState("idle");
    setIsRetake(false);
    setResultView("insights");
    startTimeRef.current = Date.now();
  }

  function handleRetakeIncorrect() {
    const incorrectQuestions = questions.filter((q, i) => !breakdown[i]?.correct);
    if (incorrectQuestions.length === 0) return;

    setQuestions(incorrectQuestions);
    setCurrentIndex(0);
    setSelectedOption(null);
    setBlankAnswer("");
    setBlankSubmitted(false);
    setBreakdown([]);
    setFinished(false);
    setSaveState("idle");
    setIsRetake(true);
    setResultView("insights");
    startTimeRef.current = Date.now();
  }

  function handleSelectMcqAnswer(optionIndex) {
    if (selectedOption !== null) return;
    setSelectedOption(optionIndex);

    const current = questions[currentIndex];
    const correct = optionIndex === current.correct_index;

    setBreakdown((prev) => [
      ...prev,
      {
        question: current.question,
        type: "mcq",
        options: current.options,
        userAnswer: current.options[optionIndex],
        correctAnswer: current.options[current.correct_index],
        correct,
        topic: current.topic || "General",
        explanation: current.explanation || "",
      },
    ]);
  }

  function handleSubmitBlank() {
    if (blankSubmitted || !blankAnswer.trim()) return;

    const current = questions[currentIndex];
    const correct =
      blankAnswer.trim().toLowerCase() === (current.correct_answer || "").trim().toLowerCase();

    setBlankSubmitted(true);
    setBreakdown((prev) => [
      ...prev,
      {
        question: current.question,
        type: "fill_blank",
        options: null,
        userAnswer: blankAnswer.trim(),
        correctAnswer: current.correct_answer,
        correct,
        topic: current.topic || "General",
        explanation: current.explanation || "",
      },
    ]);
  }

  function handleNext() {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setBlankAnswer("");
      setBlankSubmitted(false);
    } else {
      const elapsed = startTimeRef.current ? Math.round((Date.now() - startTimeRef.current) / 1000) : 0;
      setTimeTaken(elapsed);
      setResultView("insights");
      setFinished(true);
    }
  }

  async function handleSaveAnalysis() {
    setSaveState("saving");
    try {
      await saveQuizSession({
        title: `${selectedPdf?.filename || "Quiz"} — ${new Date().toLocaleDateString()}`,
        pdf_id: selectedPdf?.id ?? null,
        difficulty,
        question_type: questionType,
        score,
        total: questions.length,
        time_taken: timeTaken,
        answers: breakdown.map((b) => ({
          question: b.question,
          options: b.options,
          correct_answer: b.correctAnswer,
          user_answer: b.userAnswer,
          correct: b.correct,
          explanation: b.explanation,
          topic: b.topic,
        })),
      });
      setSaveState("saved");
    } catch (err) {
      console.error(err);
      setSaveState("error");
    }
  }

  function handleDeclineSave() {
    setSaveState("declined");
  }

  const score = breakdown.filter((b) => b.correct).length;
  const incorrectCount = breakdown.filter((b) => !b.correct).length;
  const percentage = questions.length ? Math.round((score / questions.length) * 100) : 0;
  const avgTimePerQuestion = questions.length ? Math.round(timeTaken / questions.length) : 0;
  const incorrectAnswers = breakdown
    .map((b, i) => ({ ...b, number: i + 1 }))
    .filter((b) => !b.correct);

  // Per-topic performance for the Learning Insights panel
  const topicStats = useMemo(() => {
    const map = {};
    breakdown.forEach((b) => {
      const topic = b.topic || "General";
      if (!map[topic]) map[topic] = { topic, correct: 0, total: 0 };
      map[topic].total += 1;
      if (b.correct) map[topic].correct += 1;
    });
    return Object.values(map)
      .map((t) => ({ ...t, accuracy: Math.round((t.correct / t.total) * 100) }))
      .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);
  }, [breakdown]);

  const strongestTopic = topicStats.length > 1 && topicStats[0].accuracy > 0 ? topicStats[0] : null;
  const weakestTopic =
    topicStats.length > 1 && topicStats[topicStats.length - 1].accuracy < 100
      ? topicStats[topicStats.length - 1]
      : null;

  function formatTime(seconds) {
    if (seconds < 60) return `${seconds}s`;
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  }

  function performanceLabel() {
    if (percentage === 100) return "Perfect score! 🎉";
    if (percentage >= 80) return "Excellent work!";
    if (percentage >= 60) return "Good job!";
    if (percentage >= 40) return "Getting there!";
    return "Keep practicing!";
  }
  const currentQuestion = questions[currentIndex];
  const currentType = currentQuestion?.type;
  const mcqAnswered = selectedOption !== null;
  const blankAnswered = blankSubmitted;

  return (
    <div className="quiz-container">
      <div className="quiz-card">
        <div className="quiz-header">
          <div className="quiz-title">
            <FaClipboardList className="quiz-title-icon" />
            <div>
              <h2>AI Quiz</h2>
              <p>Test yourself with an AI-generated quiz from any PDF.</p>
            </div>
          </div>

          <div className="quiz-pdf-select">
            <FaFilePdf className="select-icon" />
            <select
              value={selectedPdfId}
              onChange={handleSelectPdf}
              disabled={pdfsLoading || pdfs.length === 0}
            >
              <option value="" disabled>
                {pdfsLoading
                  ? "Loading PDFs..."
                  : pdfs.length === 0
                  ? "No PDFs uploaded yet"
                  : "Select a PDF"}
              </option>
              {pdfs.map((pdf) => (
                <option key={pdf.id} value={pdf.id}>
                  {pdf.filename}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!selectedPdf ? (
          <div className="quiz-empty">
            <FaFilePdf className="quiz-empty-icon" />
            <p>Select a PDF above to generate a quiz.</p>
          </div>
        ) : (
          <div className="quiz-body">
            {error && <div className="quiz-error-banner">{error}</div>}

            {questions.length === 0 && !generating && (
              <div className="quiz-setup">
                <div className="quiz-setup-row">
                  <label>Number of questions</label>
                  <div className="quiz-pill-group">
                    {QUESTION_COUNTS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={"quiz-pill" + (numQuestions === count ? " active" : "")}
                        onClick={() => setNumQuestions(count)}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="quiz-setup-row">
                  <label>Question type</label>
                  <div className="quiz-pill-group">
                    {QUESTION_TYPES.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={"quiz-pill" + (questionType === t.key ? " active" : "")}
                        onClick={() => setQuestionType(t.key)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="quiz-setup-row">
                  <label>Difficulty</label>
                  <div className="quiz-pill-group">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        className={"quiz-pill" + (difficulty === d.key ? " active" : "")}
                        onClick={() => setDifficulty(d.key)}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button type="button" className="quiz-generate-btn" onClick={handleGenerate}>
                  <FaMagic /> Generate Quiz
                </button>
              </div>
            )}

            {generating && (
              <div className="quiz-loading">
                <div className="quiz-spinner" />
                <p>Reading "{selectedPdf.filename}" and building your quiz...</p>
              </div>
            )}

            {!generating && questions.length > 0 && !finished && currentQuestion && (
              <div className="quiz-question-view">
                <div className="quiz-progress">
                  {isRetake ? "Retake — " : ""}Question {currentIndex + 1} of {questions.length}
                  <span className="quiz-type-tag">
                    {currentType === "mcq" ? "Multiple Choice" : "Fill in the Blank"}
                  </span>
                </div>

                <h3 className="quiz-question-text">{currentQuestion.question}</h3>

                {currentType === "mcq" ? (
                  <div className="quiz-options">
                    {currentQuestion.options.map((option, i) => {
                      const isSelected = selectedOption === i;
                      const isCorrectOption = i === currentQuestion.correct_index;

                      let className = "quiz-option";
                      if (mcqAnswered && isCorrectOption) className += " correct";
                      else if (mcqAnswered && isSelected && !isCorrectOption) className += " incorrect";

                      return (
                        <button
                          key={i}
                          type="button"
                          className={className}
                          onClick={() => handleSelectMcqAnswer(i)}
                          disabled={mcqAnswered}
                        >
                          <span>{option}</span>
                          {mcqAnswered && isCorrectOption && <FaCheckCircle />}
                          {mcqAnswered && isSelected && !isCorrectOption && <FaTimesCircle />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="quiz-blank">
                    <input
                      type="text"
                      className={
                        "quiz-blank-input" +
                        (blankAnswered
                          ? breakdown[breakdown.length - 1]?.correct
                            ? " correct"
                            : " incorrect"
                          : "")
                      }
                      placeholder="Type your answer..."
                      value={blankAnswer}
                      onChange={(e) => setBlankAnswer(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSubmitBlank()}
                      disabled={blankAnswered}
                    />

                    {!blankAnswered ? (
                      <button
                        type="button"
                        className="quiz-generate-btn"
                        onClick={handleSubmitBlank}
                        disabled={!blankAnswer.trim()}
                      >
                        Submit Answer
                      </button>
                    ) : (
                      <div
                        className={
                          "quiz-blank-feedback" +
                          (breakdown[breakdown.length - 1]?.correct ? " correct" : " incorrect")
                        }
                      >
                        {breakdown[breakdown.length - 1]?.correct ? (
                          <>
                            <FaCheckCircle /> Correct!
                          </>
                        ) : (
                          <>
                            <FaTimesCircle /> Correct answer: {currentQuestion.correct_answer}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(mcqAnswered || blankAnswered) && (
                  <button type="button" className="quiz-next-btn" onClick={handleNext}>
                    {currentIndex + 1 < questions.length ? "Next Question" : "See Results"}
                  </button>
                )}
              </div>
            )}

            {!generating && finished && resultView === "review" && (
              <div className="quiz-review">
                <button
                  type="button"
                  className="quiz-back-btn"
                  onClick={() => setResultView("insights")}
                >
                  <FaArrowLeft /> Back to Insights
                </button>

                <div className="quiz-review-header">
                  <h3>Review Mistakes</h3>
                  <p>
                    {incorrectAnswers.length} incorrect{" "}
                    {incorrectAnswers.length === 1 ? "answer" : "answers"} out of {questions.length}
                  </p>
                </div>

                {incorrectAnswers.length === 0 ? (
                  <div className="quiz-review-empty">
                    <FaCheckCircle /> No mistakes — every answer was correct!
                  </div>
                ) : (
                  <div className="quiz-review-list">
                    {incorrectAnswers.map((b) => (
                      <div key={b.number} className="quiz-review-item">
                        <div className="quiz-review-top">
                          <span className="quiz-review-number">Question {b.number}</span>
                          <span className="quiz-topic-tag">{b.topic}</span>
                        </div>
                        <p className="quiz-review-question">{b.question}</p>

                        <div className="quiz-review-answer incorrect">
                          <FaTimesCircle />
                          <span>
                            Your answer: <strong>{b.userAnswer || "—"}</strong>
                          </span>
                        </div>
                        <div className="quiz-review-answer correct">
                          <FaCheckCircle />
                          <span>
                            Correct answer: <strong>{b.correctAnswer}</strong>
                          </span>
                        </div>

                        {b.explanation && (
                          <div className="quiz-review-explanation">
                            <FaLightbulb />
                            <span>{b.explanation}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {incorrectAnswers.length > 0 && (
                  <button
                    type="button"
                    className="quiz-retake-btn"
                    onClick={handleRetakeIncorrect}
                  >
                    <FaBullseye /> Retake {incorrectCount} Incorrect Only
                  </button>
                )}
              </div>
            )}

            {!generating && finished && resultView === "insights" && (
              <div className="quiz-insights">
                <div className="quiz-insights-heading">
                  <span className="quiz-insights-eyebrow">
                    {isRetake ? "Retake · " : ""}Post-quiz: Learning Insights
                  </span>
                  <h3>Your quiz is completed!</h3>
                </div>

                <div className="quiz-score-circle large">
                  <span className="quiz-score-percent">{percentage}%</span>
                  <span className="quiz-score-fraction">
                    {score} / {questions.length}
                  </span>
                </div>

                <h4 className="quiz-performance-label">{performanceLabel()}</h4>
                <p className="quiz-insights-sub">
                  You answered {score} {score === 1 ? "question" : "questions"} correctly.
                </p>

                <div className="quiz-stat-row">
                  <div className="quiz-stat">
                    <FaCheckCircle className="quiz-stat-icon correct" />
                    <strong>{score}</strong>
                    <span>Correct</span>
                  </div>
                  <div className="quiz-stat">
                    <FaTimesCircle className="quiz-stat-icon incorrect" />
                    <strong>{incorrectCount}</strong>
                    <span>Incorrect</span>
                  </div>
                  <div className="quiz-stat">
                    <FaStopwatch className="quiz-stat-icon" />
                    <strong>{formatTime(timeTaken)}</strong>
                    <span>Total time</span>
                  </div>
                  <div className="quiz-stat">
                    <FaClipboardList className="quiz-stat-icon" />
                    <strong>{formatTime(avgTimePerQuestion)}</strong>
                    <span>Avg / question</span>
                  </div>
                </div>

                {topicStats.length > 0 && (
                  <div className="quiz-topic-card">
                    <h4>Topic Performance</h4>
                    <div className="quiz-topic-list">
                      {topicStats.map((t) => {
                        const level =
                          t.accuracy >= 80 ? "good" : t.accuracy >= 50 ? "average" : "weak";
                        return (
                          <div key={t.topic} className="quiz-topic-row">
                            <div className="quiz-topic-row-top">
                              <span className="quiz-topic-name">{t.topic}</span>
                              <span className="quiz-topic-score">
                                {t.correct}/{t.total} · {t.accuracy}%
                              </span>
                            </div>
                            <div className="quiz-topic-bar">
                              <div
                                className={"quiz-topic-bar-fill " + level}
                                style={{ width: `${t.accuracy}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(strongestTopic || weakestTopic) && (
                      <div className="quiz-topic-highlights">
                        {strongestTopic && (
                          <div className="quiz-highlight strong">
                            <span>Strongest topic</span>
                            <strong>{strongestTopic.topic}</strong>
                          </div>
                        )}
                        {weakestTopic && (
                          <div className="quiz-highlight weak">
                            <span>Needs attention</span>
                            <strong>{weakestTopic.topic}</strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ---------- Save analysis ---------- */}
                {saveState === "idle" && !isRetake && (
                  <div className="quiz-save-prompt">
                    <p>Save this analysis to "My Analysis" for later?</p>
                    <div className="quiz-save-actions">
                      <button type="button" className="quiz-save-btn" onClick={handleSaveAnalysis}>
                        <FaSave /> Save Analysis
                      </button>
                      <button type="button" className="quiz-decline-btn" onClick={handleDeclineSave}>
                        Don't Save
                      </button>
                    </div>
                  </div>
                )}

                {saveState === "saving" && <p className="quiz-save-status">Saving...</p>}
                {saveState === "saved" && (
                  <p className="quiz-save-status success">Saved to My Analysis ✓</p>
                )}
                {saveState === "declined" && <p className="quiz-save-status">Not saved.</p>}
                {saveState === "error" && (
                  <div className="quiz-save-status error">
                    Failed to save. Please try again.{" "}
                    <button type="button" className="quiz-inline-link" onClick={handleSaveAnalysis}>
                      Retry
                    </button>
                  </div>
                )}

                {/* ---------- What next ---------- */}
                <div className="quiz-next-section">
                  <h4>What would you like to do next?</h4>
                  <div className="quiz-next-grid">
                    <button
                      type="button"
                      className="quiz-next-card"
                      onClick={() => setResultView("review")}
                      disabled={incorrectCount === 0}
                    >
                      <span className="quiz-next-card-icon">
                        <FaEye />
                      </span>
                      <span className="quiz-next-card-text">
                        <strong>Review mistakes</strong>
                        <small>
                          {incorrectCount === 0
                            ? "No incorrect answers to review."
                            : "See incorrect answers and explanations."}
                        </small>
                      </span>
                    </button>

                    <button type="button" className="quiz-next-card" onClick={handleRetakeQuiz}>
                      <span className="quiz-next-card-icon">
                        <FaRedo />
                      </span>
                      <span className="quiz-next-card-text">
                        <strong>Retake quiz</strong>
                        <small>Test your understanding again.</small>
                      </span>
                    </button>
                  </div>

                  <button type="button" className="quiz-link-btn" onClick={handleGenerate}>
                    <FaMagic /> Generate a new quiz
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}