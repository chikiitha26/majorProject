import React, { useEffect, useMemo, useState } from "react";
import {
  FaChartLine,
  FaBullseye,
  FaHistory,
  FaCheckCircle,
  FaTimesCircle,
  FaTrash,
  FaArrowUp,
  FaArrowDown,
  FaMinus,
  FaFilePdf,
  FaClipboardList,
  FaTrophy,
  FaExclamationTriangle,
} from "react-icons/fa";
import {
  getQuizAnalytics,
  getQuizSessions,
  getSessionAnswers,
  deleteQuizSession,
  getPDFs,
} from "../../services/api";
import "./MyAnalysis.css";

const WEAK_THRESHOLD = 70; // topics below this accuracy are treated as weak

const TABS = [
  { key: "performance", label: "Quiz Performance", icon: <FaClipboardList /> },
  { key: "history", label: "Quiz History", icon: <FaHistory /> },
  { key: "weak", label: "Weak Topics", icon: <FaExclamationTriangle /> },
  { key: "progress", label: "Progress", icon: <FaChartLine /> },
];

function scoreLevel(pct) {
  if (pct >= 80) return "good";
  if (pct >= 50) return "average";
  return "weak";
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(seconds) {
  const n = Number(seconds) || 0;
  if (n < 60) return `${n}s`;
  return `${Math.floor(n / 60)}m ${n % 60}s`;
}

function ProgressChart({ trend }) {
  if (!trend || trend.length < 2) {
    return (
      <div className="analysis-chart-empty">
        Complete at least 2 quizzes to see your progress trend.
      </div>
    );
  }

  const width = 600;
  const height = 200;
  const padX = 36;
  const padTop = 16;
  const padBottom = 28;
  const innerH = height - padTop - padBottom;

  const points = trend.map((t, i) => ({
    x: padX + (i / (trend.length - 1)) * (width - padX * 2),
    y: padTop + innerH - (t.percentage / 100) * innerH,
    ...t,
  }));

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="analysis-chart-svg">
      {[0, 50, 100].map((v) => {
        const y = padTop + innerH - (v / 100) * innerH;
        return (
          <g key={v}>
            <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#eee" />
            <text x={padX - 8} y={y + 4} fontSize="10" fill="#999" textAnchor="end">
              {v}%
            </text>
          </g>
        );
      })}
      <path d={pathD} fill="none" stroke="#6366f1" strokeWidth="2.5" />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="4" fill="#6366f1">
          <title>{`${p.title}: ${p.percentage}%`}</title>
        </circle>
      ))}
      <text x={points[0].x} y={height - 8} fontSize="10" fill="#999" textAnchor="start">
        {formatDate(points[0].date)}
      </text>
      <text x={points[points.length - 1].x} y={height - 8} fontSize="10" fill="#999" textAnchor="end">
        {formatDate(points[points.length - 1].date)}
      </text>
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
  const [allSessions, setAllSessions] = useState([]); // unfiltered, newest first
  const [pdfs, setPdfs] = useState([]);
  const [selectedPdfFilter, setSelectedPdfFilter] = useState("all"); // "all" or a pdf id (string)
  const [activeTab, setActiveTab] = useState("performance");
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [retakeSessionId, setRetakeSessionId] = useState(null);

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    // Skip on first mount - loadInitial already fetches analytics once.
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
      setAnalytics(await getQuizAnalytics(pdfId));
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyticsLoading(false);
    }
  }

  async function refreshEverything() {
    const pdfId = selectedPdfFilter === "all" ? null : Number(selectedPdfFilter);
    const [analyticsData, sessionsData] = await Promise.all([
      getQuizAnalytics(pdfId),
      getQuizSessions(),
    ]);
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

  // Only PDFs that actually have at least one saved session are worth listing.
  const pdfIdsWithSessions = new Set(allSessions.map((s) => s.pdf_id).filter((id) => id != null));
  const filterablePdfs = pdfs.filter((p) => pdfIdsWithSessions.has(p.id));

  const visibleSessions =
    selectedPdfFilter === "all"
      ? allSessions
      : allSessions.filter((s) => String(s.pdf_id) === String(selectedPdfFilter));

  // ---------- 1. Quiz performance (computed from saved sessions) ----------
  const performance = useMemo(() => {
    const quizzes = visibleSessions.length;
    if (quizzes === 0) return null;

    const totalCorrect = visibleSessions.reduce((sum, s) => sum + (Number(s.score) || 0), 0);
    const totalQuestions = visibleSessions.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const percentages = visibleSessions.map((s) => Number(s.percentage) || 0);

    return {
      quizzes,
      totalCorrect,
      totalIncorrect: totalQuestions - totalCorrect,
      totalQuestions,
      average: Math.round(percentages.reduce((a, b) => a + b, 0) / quizzes),
      best: Math.round(Math.max(...percentages)),
      latest: visibleSessions[0], // newest first
    };
  }, [visibleSessions]);

  // ---------- 4. Progress tracking ----------
  const trend = useMemo(
    () =>
      [...visibleSessions].reverse().map((s) => ({
        date: s.created_at,
        percentage: Number(s.percentage) || 0,
        title: s.title,
      })),
    [visibleSessions]
  );

  const progress = useMemo(() => {
    if (trend.length < 2) return null;
    const first = trend[0].percentage;
    const last = trend[trend.length - 1].percentage;
    const previous = trend[trend.length - 2].percentage;
    return {
      sinceFirst: Math.round(last - first),
      sinceLast: Math.round(last - previous),
      first: Math.round(first),
      last: Math.round(last),
    };
  }, [trend]);

  // ---------- 3. Weak topics (from backend analytics) ----------
  const weakTopics = (analytics?.weak_topics || []).filter((t) => t.accuracy < WEAK_THRESHOLD);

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

      <div className="analysis-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={"analysis-tab" + (activeTab === t.key ? " active" : "")}
            onClick={() => setActiveTab(t.key)}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ================= 1. QUIZ PERFORMANCE ================= */}
      {activeTab === "performance" && performance && (
        <div className="analysis-grid">
          <div className="analysis-card">
            <div className="analysis-card-header">
              <FaBullseye />
              <span>Average Score</span>
            </div>
            <div className="analysis-big-number">{performance.average}%</div>
            <p className="analysis-sub">
              across {performance.quizzes} saved quiz{performance.quizzes !== 1 ? "zes" : ""}
            </p>
          </div>

          <div className="analysis-card">
            <div className="analysis-card-header">
              <FaTrophy />
              <span>Best Score</span>
            </div>
            <div className="analysis-big-number">{performance.best}%</div>
            <p className="analysis-sub">your highest quiz result</p>
          </div>

          <div className="analysis-card">
            <div className="analysis-card-header">
              <FaCheckCircle />
              <span>Correct Answers</span>
            </div>
            <div className="analysis-big-number correct">{performance.totalCorrect}</div>
            <p className="analysis-sub">out of {performance.totalQuestions} questions</p>
          </div>

          <div className="analysis-card">
            <div className="analysis-card-header">
              <FaTimesCircle />
              <span>Incorrect Answers</span>
            </div>
            <div className="analysis-big-number incorrect">{performance.totalIncorrect}</div>
            <p className="analysis-sub">out of {performance.totalQuestions} questions</p>
          </div>

          <div className="analysis-card wide">
            <div className="analysis-card-header">
              <FaClipboardList />
              <span>Latest Quiz</span>
            </div>
            <div className="analysis-latest">
              <div>
                <p className="analysis-session-title">{performance.latest.title}</p>
                <p className="analysis-session-meta">
                  {formatDate(performance.latest.created_at)} • {performance.latest.difficulty} •{" "}
                  {performance.latest.score}/{performance.latest.total} correct •{" "}
                  {formatTime(performance.latest.time_taken)}
                </p>
              </div>
              <span
                className={
                  "analysis-pct-badge " + scoreLevel(Number(performance.latest.percentage) || 0)
                }
              >
                {Math.round(Number(performance.latest.percentage) || 0)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. QUIZ HISTORY ================= */}
      {activeTab === "history" && (
        <div className="analysis-history">
          <div className="analysis-card-header">
            <FaHistory />
            <span>Quiz History</span>
          </div>

          {visibleSessions.length === 0 ? (
            <p className="analysis-sub">No sessions for this PDF yet.</p>
          ) : (
            visibleSessions.map((s) => {
              const pct = Math.round(Number(s.percentage) || 0);
              return (
                <div key={s.id} className="analysis-session-row">
                  <div className="analysis-session-info">
                    <p className="analysis-session-title">{s.title}</p>
                    <p className="analysis-session-meta">
                      {new Date(s.created_at).toLocaleString()} • {s.difficulty} •{" "}
                      {String(s.question_type).replace("_", " ")} • {s.score}/{s.total} correct •{" "}
                      {formatTime(s.time_taken)}
                    </p>
                  </div>
                  <div className="analysis-session-actions">
                    <span className={"analysis-pct-badge " + scoreLevel(pct)}>{pct}%</span>
                    <button
                      className="analysis-retake-link"
                      onClick={() => setRetakeSessionId(retakeSessionId === s.id ? null : s.id)}
                    >
                      <FaBullseye /> Retake Incorrect
                    </button>
                    <button
                      className="analysis-delete-btn"
                      onClick={() => handleDeleteSession(s.id)}
                      title="Delete session"
                    >
                      <FaTrash />
                    </button>
                  </div>

                  {retakeSessionId === s.id && (
                    <RetakeIncorrectWidget sessionId={s.id} onClose={() => setRetakeSessionId(null)} />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= 3. SAVED WEAK TOPICS ================= */}
      {activeTab === "weak" && (
        <div className="analysis-card">
          <div className="analysis-card-header">
            <FaExclamationTriangle />
            <span>Saved Weak Topics</span>
          </div>

          {weakTopics.length === 0 ? (
            <p className="analysis-sub">
              {analytics?.weak_topics?.length
                ? "No weak topics right now — all your topics are above " + WEAK_THRESHOLD + "%. Nice work!"
                : "Not enough data yet to identify weak topics."}
            </p>
          ) : (
            <>
              <p className="analysis-sub analysis-weak-intro">
                Topics where your accuracy is below {WEAK_THRESHOLD}% across your saved quizzes.
              </p>
              <ul className="analysis-weak-list">
                {weakTopics.map((t) => (
                  <li key={t.topic} className="analysis-weak-item">
                    <div className="analysis-weak-item-top">
                      <span className="analysis-weak-topic-name">
                        <TrendIcon trend={t.trend} />
                        {t.topic}
                      </span>
                      <span className="analysis-weak-topic-accuracy">{t.accuracy}%</span>
                    </div>
                    <div className="analysis-bar">
                      <div
                        className={"analysis-bar-fill " + scoreLevel(t.accuracy)}
                        style={{ width: `${t.accuracy}%` }}
                      />
                    </div>
                    <span className="analysis-weak-meta">
                      {t.attempts} {t.attempts === 1 ? "question" : "questions"} answered
                      {t.trend === "improving" && " • improving"}
                      {t.trend === "declining" && " • declining"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* ================= 4. PROGRESS TRACKING ================= */}
      {activeTab === "progress" && (
        <div className="analysis-grid">
          <div className="analysis-card wide">
            <div className="analysis-card-header">
              <FaChartLine />
              <span>Progress Over Time</span>
            </div>
            <ProgressChart trend={trend} />
          </div>

          {progress && (
            <>
              <div className="analysis-card">
                <div className="analysis-card-header">
                  <FaArrowUp />
                  <span>Since Previous Quiz</span>
                </div>
                <div
                  className={
                    "analysis-big-number " +
                    (progress.sinceLast > 0 ? "correct" : progress.sinceLast < 0 ? "incorrect" : "")
                  }
                >
                  {progress.sinceLast > 0 ? "+" : ""}
                  {progress.sinceLast}%
                </div>
                <p className="analysis-sub">change from your last attempt</p>
              </div>

              <div className="analysis-card">
                <div className="analysis-card-header">
                  <FaChartLine />
                  <span>Since First Quiz</span>
                </div>
                <div
                  className={
                    "analysis-big-number " +
                    (progress.sinceFirst > 0 ? "correct" : progress.sinceFirst < 0 ? "incorrect" : "")
                  }
                >
                  {progress.sinceFirst > 0 ? "+" : ""}
                  {progress.sinceFirst}%
                </div>
                <p className="analysis-sub">
                  {progress.first}% → {progress.last}%
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}