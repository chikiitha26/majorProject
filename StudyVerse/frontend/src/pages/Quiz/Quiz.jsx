import React, { useEffect, useRef, useState } from "react";
import {
  FaClipboardList,
  FaFilePdf,
  FaMagic,
  FaCheckCircle,
  FaTimesCircle,
  FaRedo,
  FaSave,
  FaBullseye,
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
  const [isRetake, setIsRetake] = useState(false);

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

      setQuestions(result.quiz.map(cleanQuizQuestion));
      startTimeRef.current = Date.now();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to generate a quiz. Please try again.");
    } finally {
      setGenerating(false);
    }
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

            {!generating && finished && (
              <div className="quiz-results">
                <div className="quiz-score-circle">
                  {score}/{questions.length}
                </div>
                <h3>
                  {score === questions.length
                    ? "Perfect score! 🎉"
                    : score >= questions.length / 2
                    ? "Nice work!"
                    : "Keep practicing!"}
                </h3>
                <p>
                  You got {score} out of {questions.length} correct in {timeTaken}s.
                </p>

                <div className="quiz-breakdown">
                  <h4>Answer Breakdown</h4>
                  {breakdown.map((b, i) => (
                    <div key={i} className={"quiz-breakdown-item" + (b.correct ? " correct" : " incorrect")}>
                      <div className="quiz-breakdown-icon">
                        {b.correct ? <FaCheckCircle /> : <FaTimesCircle />}
                      </div>
                      <div className="quiz-breakdown-text">
                        <p className="quiz-breakdown-question">{i + 1}. {b.question}</p>
                        <p className="quiz-breakdown-answer">
                          Your answer: <strong>{b.userAnswer}</strong>
                          {!b.correct && (
                            <>
                              {" "}&nbsp;•&nbsp; Correct answer: <strong>{b.correctAnswer}</strong>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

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
                {saveState === "saved" && <p className="quiz-save-status success">Saved to My Analysis ✓</p>}
                {saveState === "declined" && <p className="quiz-save-status">Not saved.</p>}
                {saveState === "error" && <p className="quiz-save-status error">Failed to save. Please try again.</p>}

                <div className="quiz-result-actions">
                  {incorrectCount > 0 && (
                    <button type="button" className="quiz-retake-btn" onClick={handleRetakeIncorrect}>
                      <FaBullseye /> Retake {incorrectCount} Incorrect Only
                    </button>
                  )}
                  <button type="button" className="quiz-generate-btn" onClick={handleGenerate}>
                    <FaRedo /> Try a New Quiz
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