import React, { useEffect, useState } from "react";
import {
  FaChartLine,
  FaBullseye,
  FaLightbulb,
  FaHistory,
  FaCheckCircle,
  FaTimesCircle,
  FaTrash,
  FaArrowUp,
  FaArrowDown,
  FaMinus,
  FaWeightHanging,
  FaFilePdf,
} from "react-icons/fa";
import {
  getQuizAnalytics,
  getQuizSessions,
  getSessionAnswers,
  deleteQuizSession,
  getPDFs,
} from "../../services/api";
import { cleanAIText } from "../../utils/cleanText";
import "./MyAnalysis.css";

function ProgressChart({ trend }) {
  if (!trend || trend.length < 2) {
    return (
      <div className="analysis-chart-empty">
        Complete at least 2 quizzes to see your progress trend.
      </div>
    );
  }

  const width = 600;
  const height = 180;
  const padding = 24;

  const points = trend.map((t, i) => {
    const x = padding + (i / (trend.length - 1)) * (width - padding * 2);
    const y = height - padding - (t.percentage / 100) * (height - padding * 2);
    return { x, y, ...t };
  });

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="analysis-chart-svg">
      {/* baseline */}
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#eee" />
      <path d={pathD} fill="none" stroke="#6366f1" strokeWidth="2.5" />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="4" fill="#6366f1">
          <title>{`${p.title}: ${p.percentage}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

function TrendIcon({ trend }) {
  if (trend === "improving") return <FaArrowUp className="trend-icon improving" title="Improving" />;
  if (trend === "declining") return <FaArrowDown className="trend-icon declining" title="Declining" />;
  if (trend === "steady") return <FaMinus className="trend-icon steady" title="Steady" />;
  return null; // not_enough_data
}

function RetakeIncorrectWidget({ sessionId, onClose }) {
  const [loading, setLoading] = useState(true);
  const [incorrectAnswers, setIncorrectAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [localScore, setLocalScore] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    load();
  }, [sessionId]);

  async function load() {
    setLoading(true);
    try {
      const data = await getSessionAnswers(sessionId);
      setIncorrectAnswers((data || []).filter((a) => !a.correct));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const current = incorrectAnswers[index];

  function handleSubmit() {
    if (!userInput.trim() || submitted) return;
    const correct = userInput.trim().toLowerCase() === (current.correct_answer || "").trim().toLowerCase();
    setWasCorrect(correct);
    setSubmitted(true);
    if (correct) setLocalScore((s) => s + 1);
  }

  function handleSubmitOption(option) {
    if (submitted) return;
    const correct = option === current.correct_answer;
    setWasCorrect(correct);
    setSubmitted(true);
    if (correct) setLocalScore((s) => s + 1);
  }

  function handleNext() {
    if (index + 1 < incorrectAnswers.length) {
      setIndex((i) => i + 1);
      setSubmitted(false);
      setUserInput("");
    } else {
      setDone(true);
    }
  }

  if (loading) return <div className="retake-widget"><p>Loading incorrect questions...</p></div>;

  if (incorrectAnswers.length === 0) {
    return (
      <div className="retake-widget">
        <p>No incorrect answers found for this session.</p>
        <button className="analysis-close-btn" onClick={onClose}>Close</button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="retake-widget">
        <h4>Retake complete: {localScore}/{incorrectAnswers.length}</h4>
        <button className="analysis-close-btn" onClick={onClose}>Close</button>
      </div>
    );
  }

  return (
    <div className="retake-widget">
      <div className="retake-progress">Question {index + 1} of {incorrectAnswers.length}</div>
      <p className="retake-question">{current.question}</p>

      {current.options && current.options.length > 0 ? (
        <div className="retake-options">
          {current.options.map((opt, i) => {
            let cls = "retake-option";
            if (submitted && opt === current.correct_answer) cls += " correct";
            else if (submitted && opt === userInput) cls += " incorrect";
            return (
              <button
                key={i}
                className={cls}
                disabled={submitted}
                onClick={() => {
                  setUserInput(opt);
                  handleSubmitOption(opt);
                }}
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="retake-blank">
          <input
            type="text"
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            disabled={submitted}
            placeholder="Type your answer..."
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          />
          {!submitted && (
            <button className="analysis-close-btn" onClick={handleSubmit}>Submit</button>
          )}
        </div>
      )}

      {submitted && (
        <div className={"retake-feedback" + (wasCorrect ? " correct" : " incorrect")}>
          {wasCorrect ? <><FaCheckCircle /> Correct!</> : <><FaTimesCircle /> Correct answer: {current.correct_answer}</>}
        </div>
      )}

      {submitted && (
        <button className="analysis-close-btn" onClick={handleNext}>
          {index + 1 < incorrectAnswers.length ? "Next" : "Finish"}
        </button>
      )}
    </div>
  );
}

export default function MyAnalysis() {
  const [analytics, setAnalytics] = useState(null);
  const [allSessions, setAllSessions] = useState([]); // unfiltered, for building history + filter options
  const [pdfs, setPdfs] = useState([]);
  const [selectedPdfFilter, setSelectedPdfFilter] = useState("all"); // "all" or a pdf id (string)
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [retakeSessionId, setRetakeSessionId] = useState(null);

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    // Skip on first mount — loadInitial already fetches analytics once.
    if (loading) return;
    loadAnalytics(selectedPdfFilter);
  }, [selectedPdfFilter]);

  async function loadInitial() {
    setLoading(true);
    setError(null);
    try {
      const [analyticsData, sessionsData, pdfsData] = await Promise.all([
        getQuizAnalytics(),
        getQuizSessions(),
        getPDFs(),
      ]);
      setAnalytics(analyticsData);
      setAllSessions(sessionsData);
      setPdfs(pdfsData);
    } catch (err) {
      console.error(err);
      setError("Failed to load your analysis. Please refresh and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function loadAnalytics(pdfFilter) {
    setAnalyticsLoading(true);
    try {
      const pdfId = pdfFilter === "all" ? null : Number(pdfFilter);
      const analyticsData = await getQuizAnalytics(pdfId);
      setAnalytics(analyticsData);
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyticsLoading(false);
    }
  }

  async function refreshEverything() {
    const pdfId = selectedPdfFilter === "all" ? null : Number(selectedPdfFilter);
    const [analyticsData, sessionsData] = await Promise.all([getQuizAnalytics(pdfId), getQuizSessions()]);
    setAnalytics(analyticsData);
    setAllSessions(sessionsData);
  }

  async function handleDeleteSession(id) {
    const confirmed = window.confirm("Delete this saved quiz session? This cannot be undone.");
    if (!confirmed) return;

    try {
      await deleteQuizSession(id);
      await refreshEverything();
    } catch (err) {
      console.error(err);
    }
  }

  // Only PDFs that actually have at least one saved session are worth
  // showing in the filter — no point listing PDFs with no quiz history.
  const pdfIdsWithSessions = new Set(allSessions.map((s) => s.pdf_id).filter((id) => id != null));
  const filterablePdfs = pdfs.filter((p) => pdfIdsWithSessions.has(p.id));

  const visibleSessions =
    selectedPdfFilter === "all"
      ? allSessions
      : allSessions.filter((s) => String(s.pdf_id) === String(selectedPdfFilter));

  if (loading) {
    return (
      <div className="analysis-container">
        <div className="analysis-loading">Loading your analysis...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="analysis-container">
        <div className="analysis-loading">{error}</div>
      </div>
    );
  }

  if (!allSessions.length) {
    return (
      <div className="analysis-container">
        <div className="analysis-empty-card">
          <FaChartLine className="analysis-empty-icon" />
          <h2>My Analysis</h2>
          <p>Complete and save a quiz to start seeing your performance analysis here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="analysis-container">
      <div className="analysis-filter-bar">
        <div className="analysis-filter-select">
          <FaFilePdf className="select-icon" />
          <select value={selectedPdfFilter} onChange={(e) => setSelectedPdfFilter(e.target.value)}>
            <option value="all">All PDFs</option>
            {filterablePdfs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.filename}
              </option>
            ))}
          </select>
        </div>
        {analyticsLoading && <span className="analysis-filter-loading">Updating...</span>}
      </div>

      <div className="analysis-grid">
        <div className="analysis-card">
          <div className="analysis-card-header">
            <FaBullseye />
            <span>Average Score</span>
          </div>
          <div className="analysis-big-number">{analytics.average_percentage}%</div>
          <p className="analysis-sub">across {analytics.total_sessions} saved quiz{analytics.total_sessions !== 1 ? "zes" : ""}</p>
        </div>

        <div className="analysis-card">
          <div className="analysis-card-header">
            <FaWeightHanging />
            <span>Difficulty-Adjusted Score</span>
          </div>
          <div className="analysis-big-number">{analytics.difficulty_adjusted_average}%</div>
          <p className="analysis-sub">weights Hard quizzes above Easy ones</p>
        </div>

        <div className="analysis-card wide">
          <div className="analysis-card-header">
            <FaChartLine />
            <span>Progress Over Time</span>
          </div>
          <ProgressChart trend={analytics.trend} />
        </div>

        <div className="analysis-card">
          <div className="analysis-card-header">
            <FaBullseye />
            <span>Weak Topics</span>
          </div>
          {analytics.weak_topics.length === 0 ? (
            <p className="analysis-sub">Not enough data yet to identify weak topics.</p>
          ) : (
            <ul className="analysis-weak-topics">
              {analytics.weak_topics.map((t) => (
                <li key={t.topic}>
                  <span className="analysis-weak-topic-name">
                    <TrendIcon trend={t.trend} />
                    {t.topic}
                  </span>
                  <span className="analysis-weak-topic-accuracy">{t.accuracy}%</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="analysis-card wide">
          <div className="analysis-card-header">
            <FaLightbulb />
            <span>AI Recommendations</span>
          </div>
          <div className="analysis-recommendations">{cleanAIText(analytics.recommendations)}</div>
        </div>
      </div>

      <div className="analysis-history">
        <div className="analysis-card-header">
          <FaHistory />
          <span>Quiz History</span>
        </div>

        {visibleSessions.length === 0 ? (
          <p className="analysis-sub">No sessions for this PDF yet.</p>
        ) : (
          visibleSessions.map((s) => (
          <div key={s.id} className="analysis-session-row">
            <div className="analysis-session-info">
              <p className="analysis-session-title">{s.title}</p>
              <p className="analysis-session-meta">
                {new Date(s.created_at).toLocaleString()} • {s.difficulty} • {s.question_type} • {s.score}/{s.total} ({s.percentage}%) • {s.time_taken}s
              </p>
            </div>
            <div className="analysis-session-actions">
              <button
                className="analysis-retake-link"
                onClick={() => setRetakeSessionId(retakeSessionId === s.id ? null : s.id)}
              >
                <FaBullseye /> Retake Incorrect
              </button>
              <button className="analysis-delete-btn" onClick={() => handleDeleteSession(s.id)} title="Delete session">
                <FaTrash />
              </button>
            </div>

            {retakeSessionId === s.id && (
              <RetakeIncorrectWidget sessionId={s.id} onClose={() => setRetakeSessionId(null)} />
            )}
          </div>
          ))
        )}
      </div>
    </div>
  );
}