import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import MyPDFsCard from "../MyPDFs/MyPDFsCard";
import Tutor from "../Tutor/Tutor";
import Summary from "../Summary/Summary";
import Quiz from "../Quiz/Quiz";
import MyAnalysis from "../MyAnalysis/MyAnalysis";
import "./Home.css";

// Constants
import {
  DEFAULT_MINUTES,
  SHORT_BREAK_MINUTES,
  LONG_BREAK_MINUTES,
  SESSIONS_BEFORE_LONG_BREAK,
  HEATMAP_DAYS,
  WEEKDAY_LABELS,
  QUOTES,
} from "../../constants/dashboardConstants";

// Helpers
import {
  getDateStr,
  formatFocusTime,
  playAlarmBeep,
} from "../../utils/helpers";

// Hooks
import { useUserState } from "../../hooks/useUserState";

// Layout
import Header from "../../components/layout/Header";
import Sidebar from "../../components/layout/Sidebar";
// TODO: confirm "deletePDF" is the real export name in services/api.js
import {
  getPDFs,
  deletePDF,
  uploadPDF,
  getPDFDownloadUrl,
  getLabels,
  createLabel as createLabelApi,
  deleteLabel as deleteLabelApi,
  addLabelToPDF,
  removeLabelFromPDF,
  getQuizSessions,
  getQuizAnalytics,
  getActivity,
  getTodos,
  createTodo,
  updateTodo,
  deleteTodo,
  reorderTodos,
} from "../../services/api";
// Dashboard
import WelcomeBanner from "../../components/dashboard/WelcomeBanner";
import TopStatCards from "../../components/dashboard/TopStatCards";
import WeeklyProgressChart from "../../components/dashboard/WeeklyProgressChart";
import UploadPDFCard from "../../components/dashboard/UploadPDFCard";
import AIActivityFeed from "../../components/dashboard/AIActivityFeed";
import TodoList from "../../components/dashboard/TodoList";
import PendingTasks from "../../components/dashboard/PendingTasks";
import CalendarCard from "../../components/dashboard/CalendarCard";
import StudyStreakCard from "../../components/dashboard/StudyStreakCard";
import PomodoroTimerCard from "../../components/dashboard/PomodoroTimerCard";

// Feedback
import ToastStack from "../../components/feedback/ToastStack";
import ConfettiBurst from "../../components/feedback/ConfettiBurst";
import EmptyState from "../../components/feedback/EmptyState";

// Modals
import SettingsModal from "../../components/modals/SettingsModal";

let nextToastId = 1;

// Labels shown in the EmptyState placeholder for non-home sidebar tabs
const NAV_LABELS = {
  home: "Home",
  tutor: "AI Tutor",
  quiz: "AI Quiz",
  pdfs: "My PDFs",
  summary: "Summary",
  flashcards: "Flashcards",
  interview: "Mock Interview",
  rooms: "Focus Rooms",
  analysis: "My Analysis",
};

// The user's LOCAL date, e.g. "2026-10-06". The backend uses it to decide
// what belongs to Today and what has rolled over into Pending.
function localDateStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export default function Home() {
  /* ---------------- Persisted preferences (saved per user in Supabase) ---------------- */

  const [theme, setTheme] = useUserState("theme", "light");
  const [settings, setSettings, settingsLoaded] = useUserState("settings", {
    notifications: true,
    alarmSound: true,
    autoBreak: true,
    language: "English",
    timerDuration: DEFAULT_MINUTES,
  });
  const [streakData, setStreakData, streakLoaded] = useUserState("streak", {
    currentStreak: 0,
    bestStreak: 0,
    lastStudyDate: null,
    completedDates: [],
  });
  const [focusLog, setFocusLog] = useUserState("focus_log", {});
  const [sessionHistory, setSessionHistory] = useUserState("session_history", []);


const [pdfs, setPdfs] = useState([]);
const [pdfsLoading, setPdfsLoading] = useState(true);
const [pdfsError, setPdfsError] = useState(null);
const [dashboardStats, setDashboardStats] = useState({
  quizCount: 0,
  studyHours: "0h",
  aiScore: "—",
});
const [labels, setLabels] = useState([]); // [{ id, name }]

  /* ---------------- Active sidebar view ---------------- */

  const [activeView, setActiveView] = useState("home"); // 'home' | 'tutor' | 'quiz' | 'pdfs' | ...

  /* ---------------- Pomodoro timer state ---------------- */

  const [selectedMinutes, setSelectedMinutes] = useState(settings.timerDuration || DEFAULT_MINUTES);
  const [mode, setMode] = useState("focus"); // 'focus' | 'short' | 'long'
  const [timeLeft, setTimeLeft] = useState(selectedMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [lastCompletedMode, setLastCompletedMode] = useState(null);
  const [sessionCount, setSessionCount] = useState(0);

  // Settings now arrive from Supabase a moment after first render, so apply
  // the user's saved timer length once they load (only once, and never
  // while a session is already running).
  const [timerSynced, setTimerSynced] = useState(false);
  if (settingsLoaded && !timerSynced) {
    setTimerSynced(true);

    const saved = settings.timerDuration || DEFAULT_MINUTES;
    setSelectedMinutes(saved);
    if (mode === "focus" && !isRunning) setTimeLeft(saved * 60);
  }

  /* ---------------- Todos ---------------- */

  // Loaded from the database for the logged-in user (starts empty).
  const [todos, setTodos] = useState([]);
  // Unfinished tasks from earlier days (read-only list: no adding here).
  const [pendingTodos, setPendingTodos] = useState([]);
  const [todosLoading, setTodosLoading] = useState(true);
  const [todoAdding, setTodoAdding] = useState(false);
  const [newTodoText, setNewTodoText] = useState("");
  const [newTodoPriority, setNewTodoPriority] = useState("medium");
  const dragIdRef = useRef(null);
  const [dragOverId, setDragOverId] = useState(null);

  /* ---------------- AI Activity feed ---------------- */

  // Loaded from the database: only this user's own AI activity.
  const [aiActivity, setAiActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const loadActivity = useCallback(async () => {
    try {
      const data = await getActivity(30);
      setAiActivity(data || []);
    } catch (err) {
      console.error("Could not load AI activity:", err.message);
    } finally {
      setActivityLoading(false);
    }
  }, []);

  // Refresh on first load and every time the user comes back to Home
  // (e.g. after using Quiz / Summary / Tutor in another tab of the app).
  useEffect(() => {
    if (activeView === "home") loadActivity();
  }, [activeView, loadActivity]);

  // Activity expires after 24 hours. While the dashboard stays open, re-check
  // every 5 minutes so expired items drop off without a manual refresh.
  useEffect(() => {
    if (activeView !== "home") return;
    const id = window.setInterval(loadActivity, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [activeView, loadActivity]);

  /* ---------------- Global search ---------------- */

  const [searchQuery, setSearchQuery] = useState("");
  const normalizedQuery = searchQuery.trim().toLowerCase();

  /* ---------------- Toasts ---------------- */

  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = "info") => {
    const id = nextToastId++;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  /* ---------------- UI: profile dropdown + settings modal ---------------- */

  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const profileRef = useRef(null);
  const modalRef = useRef(null);
  const settingsButtonRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfile(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /* Settings modal: focus trap + Escape-to-close, restores focus on close */
  useEffect(() => {
    if (!showSettings) return;
    const modalNode = modalRef.current;
    if (!modalNode) return;

    const focusable = modalNode.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first && first.focus();

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setShowSettings(false);
        return;
      }
      if (e.key === "Tab" && focusable.length > 0) {
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      settingsButtonRef.current && settingsButtonRef.current.focus();
    };
  }, [showSettings]);

  /* ---------------- Calendar (memoized) ---------------- */

  const { monthLabel, year, calendarDays, todayDate } = useMemo(() => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let day = 1; day <= daysInMonth; day++) days.push(day);

    return {
      monthLabel: today.toLocaleString("default", { month: "long" }),
      year: currentYear,
      calendarDays: days,
      todayDate: today.getDate(),
    };
  }, []);

  const [selectedCalendarDay, setSelectedCalendarDay] = useState(todayDate);

  const selectedCalendarDateStr = useMemo(() => {
    const today = new Date();
    const d = new Date(today.getFullYear(), today.getMonth(), selectedCalendarDay);
    return d.toISOString().slice(0, 10);
  }, [selectedCalendarDay]);

  const selectedDayFocusMinutes = focusLog[selectedCalendarDateStr] || 0;

  /* ---------------- Quote of the day (deterministic per calendar day) ---------------- */

  const quote = useMemo(() => {
    const start = new Date(new Date().getFullYear(), 0, 0);
    const dayOfYear = Math.floor((new Date() - start) / 86400000);
    return QUOTES[dayOfYear % QUOTES.length];
  }, []);

  /* ---------------- Study streak: rolling last 7 days + monthly heatmap ---------------- */

  const last7Days = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dateStr = getDateStr(-i);
      const weekdayIndex = new Date(`${dateStr}T00:00:00`).getDay();
      days.push({
        dateStr,
        label: WEEKDAY_LABELS[weekdayIndex],
        done: streakData.completedDates.includes(dateStr),
        isToday: i === 0,
      });
    }
    return days;
  }, [streakData.completedDates]);

  const [streakView, setStreakView] = useState("week"); // 'week' | 'month'

  const monthlyHeatmap = useMemo(() => {
    const days = [];
    for (let i = HEATMAP_DAYS - 1; i >= 0; i--) {
      const dateStr = getDateStr(-i);
      days.push({
        dateStr,
        done: streakData.completedDates.includes(dateStr),
        minutes: focusLog[dateStr] || 0,
      });
    }
    return days;
  }, [streakData.completedDates, focusLog]);

  const todaysFocusMinutes = focusLog[getDateStr(0)] || 0;

  // Weekly Progress chart: the user's real focus-timer time for the last 7 days
  const weeklyChartData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dateStr = getDateStr(-i);
      const minutes = focusLog[dateStr] || 0;
      days.push({
        day: WEEKDAY_LABELS[new Date(`${dateStr}T00:00:00`).getDay()],
        hours: Math.round((minutes / 60) * 10) / 10,
      });
    }
    return days;
  }, [focusLog]);

  /* ---------------- Confetti on new best streak ---------------- */

  const [showConfetti, setShowConfetti] = useState(false);
  const prevBestStreakRef = useRef(streakData.bestStreak);
  useEffect(() => {
  loadPDFs();
  loadLabels();
}, []);

  // Quiz count + study time come from the user's saved quizzes. Refresh them
  // on first load, whenever the user comes back to Home (e.g. after finishing
  // a quiz) and whenever the profile menu is opened, so the numbers are never stale.
  useEffect(() => {
    if (showProfile || activeView === "home") loadDashboardStats();
  }, [showProfile, activeView]);

async function loadDashboardStats() {
  try {
    const [sessions, analytics] = await Promise.all([getQuizSessions(), getQuizAnalytics()]);

    const totalSeconds = sessions.reduce((sum, s) => sum + (s.time_taken || 0), 0);
    const totalHours = totalSeconds / 3600;
    const studyHours =
      totalHours < 1
        ? `${Math.round(totalSeconds / 60)}m`
        : `${totalHours.toFixed(1)}h`;

    setDashboardStats({
      quizCount: sessions.length,
      studyHours,
      aiScore: sessions.length > 0 ? `${analytics.average_percentage}%` : "—",
    });
  } catch (err) {
    console.error(err);
    // Leave dashboard stats at their zeroed defaults rather than blocking the page
  }
}

async function loadLabels() {
  try {
    const data = await getLabels();
    setLabels(data); // [{ id, name }]
  } catch (err) {
    console.error(err);
    addToast("Failed to load labels", "error");
  }
}

async function loadPDFs() {
  setPdfsLoading(true);
  setPdfsError(null);
  try {
    const data = await getPDFs();

    const mapped = data.map((pdf) => ({
      id: pdf.id,
      name: pdf.filename,
      storagePath: pdf.storage_path,
      uploadedAt: new Date(pdf.uploaded_at).toLocaleString(),
      uploadedAtTs: new Date(pdf.uploaded_at).getTime(),
      size: pdf.size || 0,
      // pdf_labels comes from the Supabase relationship embed:
      // [{ label_id, labels: { id, name } }, ...] → flatten to [{ id, name }]
      labels: (pdf.pdf_labels || [])
        .map((pl) => pl.labels)
        .filter(Boolean),
    }));

    setPdfs(mapped);
  } catch (err) {
    console.error(err);
    setPdfsError("Failed to load PDFs. Please check your connection and try again.");
    addToast("Failed to load PDFs", "error");
  } finally {
    setPdfsLoading(false);
  }
}

  const streakBaselineSetRef = useRef(false);
  useEffect(() => {
    if (!streakLoaded) return;

    // The streak is loaded from Supabase after first render. Treat the
    // saved best streak as the starting point so we don't celebrate it
    // as a "new" record every time the user logs in.
    if (!streakBaselineSetRef.current) {
      streakBaselineSetRef.current = true;
      prevBestStreakRef.current = streakData.bestStreak;
      return;
    }

    if (streakData.bestStreak > prevBestStreakRef.current) {
      setShowConfetti(true);
      addToast(`New best streak: ${streakData.bestStreak} days! 🎉`, "success");
      const timeout = window.setTimeout(() => setShowConfetti(false), 2200);
      prevBestStreakRef.current = streakData.bestStreak;
      return () => window.clearTimeout(timeout);
    }
    prevBestStreakRef.current = streakData.bestStreak;
  }, [streakData.bestStreak, streakLoaded, addToast]);

  /* ---------------- Notifications ---------------- */

  const sendNotification = useCallback(
    (title, body) => {
      if (
        settings.notifications &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(title, { body });
        } catch (e) {
          // Notifications unsupported in this context — ignore.
        }
      }
      // Always mirror it as an in-app toast, since browser notifications
      // require a permission grant the user may not have given.
      addToast(body || title, "info");
    },
    [settings.notifications, addToast]
  );

  const handleNotificationsToggle = useCallback(
    (e) => {
      const checked = e.target.checked;
      if (
        checked &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "default"
      ) {
        Notification.requestPermission();
      }
      setSettings((prev) => ({ ...prev, notifications: checked }));
    },
    [setSettings]
  );

  /* ---------------- Focus log + streak updates ---------------- */

  const logFocusMinutes = useCallback(
    (mins) => {
      const today = getDateStr(0);
      setFocusLog((prev) => ({ ...prev, [today]: (prev[today] || 0) + mins }));
    },
    [setFocusLog]
  );

  const updateStreak = useCallback(() => {
    const today = getDateStr(0);
    setStreakData((prev) => {
      if (prev.lastStudyDate === today) return prev; // already logged today
      const yesterday = getDateStr(-1);
      const newCurrent = prev.lastStudyDate === yesterday ? prev.currentStreak + 1 : 1;
      const newBest = Math.max(prev.bestStreak, newCurrent);
      const completedDates = [...prev.completedDates, today].slice(-60);
      return {
        currentStreak: newCurrent,
        bestStreak: newBest,
        lastStudyDate: today,
        completedDates,
      };
    });
  }, [setStreakData]);

const handlePDFUpload = useCallback(async (file) => {
  try {
    const result = await uploadPDF(file);

    if (!result || result.id === undefined) {
      throw new Error(result?.detail || "Upload did not return a valid PDF record.");
    }

    await loadPDFs();
    loadActivity();
    addToast("PDF uploaded successfully!", "success");
    alert("PDF uploaded successfully!");
  } catch (err) {
    console.error(err);
    addToast("Failed to upload PDF", "error");
  }
}, [addToast, loadActivity]);
const handleRemovePDF = useCallback(
  async (id) => {
    try {
      await deletePDF(id);
      setPdfs((prev) => prev.filter((pdf) => pdf.id !== id));
      addToast("PDF removed", "info");
      alert("PDF deleted successfully!");
    } catch (err) {
      console.error(err);
      addToast("Failed to remove PDF", "error");
      alert("Failed to delete PDF. Please try again.");
    }
  },
  [addToast]
);
const handleDownloadPDF = useCallback(
  async (id) => {
    try {
      const { url, filename } = await getPDFDownloadUrl(id);

      // Trigger the browser download without navigating away from the app.
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || "document.pdf";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      alert("PDF downloaded successfully!");
    } catch (err) {
      console.error(err);
      addToast("Failed to download PDF", "error");
      alert("Failed to download PDF. Please try again.");
    }
  },
  [addToast]
);
const handleCreateLabel = useCallback(
  async (name) => {
    const trimmed = (name || "").trim();
    if (!trimmed) return;

    try {
      const newLabel = await createLabelApi(trimmed);
      setLabels((prev) => [...prev, newLabel]);
    } catch (err) {
      console.error(err);
      addToast("Failed to create label", "error");
    }
  },
  [addToast]
);

const handleUpdateLabels = useCallback(
  async (id, labelId) => {
    try {
      await addLabelToPDF(id, labelId);
      const label = labels.find((l) => l.id === Number(labelId));

      setPdfs((prev) =>
        prev.map((pdf) => {
          if (pdf.id !== id) return pdf;
          const currentLabels = pdf.labels || [];
          if (currentLabels.some((l) => l.id === Number(labelId))) return pdf; // already tagged
          return { ...pdf, labels: [...currentLabels, label].filter(Boolean) };
        })
      );
      addToast(`🏷️ Label "${label?.name || ""}" added`, "info");
    } catch (err) {
      console.error(err);
      addToast("Failed to add label", "error");
    }
  },
  [labels, addToast]
);

const handleRemoveLabelFromPdf = useCallback(
  async (id, labelId) => {
    try {
      await removeLabelFromPDF(id, labelId);
      setPdfs((prev) =>
        prev.map((pdf) =>
          pdf.id === id
            ? { ...pdf, labels: (pdf.labels || []).filter((l) => l.id !== labelId) }
            : pdf
        )
      );
    } catch (err) {
      console.error(err);
      addToast("Failed to remove label", "error");
    }
  },
  [addToast]
);

const handleDeleteLabelEverywhere = useCallback(
  async (labelId) => {
    try {
      await deleteLabelApi(labelId);
      setLabels((prev) => prev.filter((l) => l.id !== labelId));
      setPdfs((prev) =>
        prev.map((pdf) => ({
          ...pdf,
          labels: (pdf.labels || []).filter((l) => l.id !== labelId),
        }))
      );
      addToast(`🗑️ Label deleted`, "info");
    } catch (err) {
      console.error(err);
      addToast("Failed to delete label", "error");
    }
  },
  [addToast]
);
  const logSessionHistory = useCallback(
    (completedMode, minutes) => {
      setSessionHistory((prev) =>
        [
          { id: `${Date.now()}`, mode: completedMode, minutes, completedAt: new Date().toISOString() },
          ...prev,
        ].slice(0, 10)
      );
    },
    [setSessionHistory]
  );

  /* ---------------- Timer countdown ---------------- */
  // Single interval owns the countdown. Do NOT add a second setInterval anywhere else —
  // two intervals racing on the same state causes double-speed countdowns and can skip past 0.
  useEffect(() => {
    if (!isRunning || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, timeLeft]);

  /* ---------------- Session completion (focus <-> break transitions) ---------------- */

  const handleSessionComplete = useCallback(() => {
    setIsRunning(false);
    setSessionComplete(true);
    setLastCompletedMode(mode);

    if (settings.alarmSound) playAlarmBeep();

    if (mode === "focus") {
      logFocusMinutes(selectedMinutes);
      logSessionHistory("focus", selectedMinutes);
      updateStreak();
      sendNotification("Focus session complete! 🎉", "Time for a well-earned break.");

      setSessionCount((prev) => {
        const next = prev + 1;
        const isLong = next % SESSIONS_BEFORE_LONG_BREAK === 0;
        const nextMode = isLong ? "long" : "short";
        const nextDuration = isLong ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES;

        setMode(nextMode);
        setTimeLeft(nextDuration * 60);

        if (settings.autoBreak) {
          setIsRunning(true);
          setSessionComplete(false);
        }
        return next;
      });
    } else {
      logSessionHistory(mode, mode === "long" ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES);
      sendNotification("Break's over! ⏰", "Ready for another focus session?");
      setMode("focus");
      setTimeLeft(selectedMinutes * 60);
    }
  }, [
    mode,
    selectedMinutes,
    settings.alarmSound,
    settings.autoBreak,
    logFocusMinutes,
    logSessionHistory,
    updateStreak,
    sendNotification,
  ]);

  useEffect(() => {
    if (isRunning && timeLeft === 0) {
      handleSessionComplete();
    }
  }, [isRunning, timeLeft, handleSessionComplete]);

  /* ---------------- Timer controls ---------------- */

  const startTimer = useCallback(() => {
    setSessionComplete(false);
    setIsRunning(true);
  }, []);

  const pauseTimer = useCallback(() => {
    setIsRunning(false);
  }, []);

  const resetTimer = useCallback(() => {
    setIsRunning(false);
    setSessionComplete(false);
    const duration =
      mode === "focus" ? selectedMinutes : mode === "long" ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES;
    setTimeLeft(duration * 60);
  }, [mode, selectedMinutes]);

  const handleDurationChange = useCallback(
    (e) => {
      const mins = Number(e.target.value);
      setSelectedMinutes(mins);
      setSettings((prev) => ({ ...prev, timerDuration: mins }));
      setIsRunning(false);
      setSessionComplete(false);
      if (mode === "focus") {
        setTimeLeft(mins * 60);
      }
    },
    [mode, setSettings]
  );

  const modeDurationMinutes =
    mode === "focus" ? selectedMinutes : mode === "long" ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES;

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const progressDeg = (timeLeft / (modeDurationMinutes * 60)) * 360;
  const progressPct = Math.round((timeLeft / (modeDurationMinutes * 60)) * 100);
  const cycleDisplay = (sessionCount % SESSIONS_BEFORE_LONG_BREAK) + 1;

  /* ---------------- Keyboard shortcuts: Space = start/pause, R = reset ---------------- */

  useEffect(() => {
    function handleKeyDown(e) {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (showSettings) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (isRunning) {
          pauseTimer();
        } else if (timeLeft > 0) {
          startTimer();
        }
      } else if (e.key.toLowerCase() === "r") {
        resetTimer();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isRunning, timeLeft, showSettings, startTimer, pauseTimer, resetTimer]);

  /* ---------------- Tab title reflects the running countdown ---------------- */

  useEffect(() => {
    const originalTitle = "StudyVerse";
    if (isRunning) {
      document.title = `${minutes}:${seconds} · ${mode === "focus" ? "Focus" : mode === "short" ? "Short Break" : "Long Break"}`;
    } else {
      document.title = originalTitle;
    }
    return () => {
      document.title = originalTitle;
    };
  }, [isRunning, minutes, seconds, mode]);

  /* ---------------- Todo logic ---------------- */

  const loadedDayRef = useRef(null);

  const loadTodos = useCallback(async () => {
    const day = localDateStr();
    try {
      const data = await getTodos(day);
      loadedDayRef.current = day;
      setTodos(data?.today || []);
      setPendingTodos(data?.pending || []);
    } catch (error) {
      console.error("Could not load tasks:", error.message);
      addToast("Failed to load your tasks", "error");
    } finally {
      setTodosLoading(false);
    }
  }, [addToast]);

  // Load this user's tasks. The backend only returns the caller's own rows.
  useEffect(() => {
    loadTodos();
  }, [loadTodos]);

  // New day -> reload so yesterday's unfinished tasks move to Pending.
  // Fires at local midnight, and when the tab becomes visible again.
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2
    );
    const timer = setTimeout(loadTodos, nextMidnight - now);

    const onVisible = () => {
      if (document.visibilityState === "visible" && loadedDayRef.current !== localDateStr()) {
        loadTodos();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadTodos]);

  // Works for tasks in either card (Today or Pending).
  const toggleTodo = useCallback(
    async (id) => {
      const current =
        todos.find((t) => t.id === id) || pendingTodos.find((t) => t.id === id);
      if (!current) return;

      const done = !current.done;
      const apply = (value) => (prev) =>
        prev.map((t) => (t.id === id ? { ...t, done: value } : t));

      setTodos(apply(done));
      setPendingTodos(apply(done));

      try {
        await updateTodo(id, { done });
      } catch (error) {
        setTodos(apply(!done));
        setPendingTodos(apply(!done));
        addToast("Could not update the task", "error");
      }
    },
    [todos, pendingTodos, addToast]
  );

  const addTodo = useCallback(
    async (e) => {
      e.preventDefault();
      const text = newTodoText.trim();
      if (!text || todoAdding) return;

      setTodoAdding(true);
      try {
        const created = await createTodo(text, newTodoPriority, localDateStr());
        setTodos((prev) => [...prev, created]);
        setNewTodoText("");
      } catch (error) {
        addToast(error.message || "Could not add the task", "error");
      } finally {
        setTodoAdding(false);
      }
    },
    [newTodoText, newTodoPriority, todoAdding, addToast]
  );

  const removeTodo = useCallback(
    async (id) => {
      // A pending task can only be deleted once it has been completed.
      const pending = pendingTodos.find((t) => t.id === id);
      if (pending && !pending.done) {
        addToast("Complete this pending task before deleting it", "error");
        return;
      }

      const snapshot = todos;
      const pendingSnapshot = pendingTodos;
      setTodos((prev) => prev.filter((t) => t.id !== id));
      setPendingTodos((prev) => prev.filter((t) => t.id !== id));

      try {
        await deleteTodo(id);
      } catch (error) {
        setTodos(snapshot);
        setPendingTodos(pendingSnapshot);
        addToast(error.message || "Could not remove the task", "error");
      }
    },
    [todos, pendingTodos, addToast]
  );

  const handleTodoDragStart = useCallback((id) => {
    dragIdRef.current = id;
  }, []);

  const handleTodoDragOver = useCallback((e, id) => {
    e.preventDefault();
    setDragOverId(id);
  }, []);

  const handleTodoDragLeave = useCallback((id) => {
    setDragOverId((current) => (current === id ? null : current));
  }, []);

  const handleTodoDrop = useCallback((targetId) => {
    const fromId = dragIdRef.current;
    setDragOverId(null);
    if (fromId == null || fromId === targetId) return;
    dragIdRef.current = null;

    const previous = todos;
    const next = [...previous];
    const fromIdx = next.findIndex((t) => t.id === fromId);
    const toIdx = next.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);

    setTodos(next);
    reorderTodos(next.map((t) => t.id)).catch(() => {
      setTodos(previous);
      addToast("Could not save the new order", "error");
    });
  }, [todos, addToast]);

  const filteredTodos = useMemo(() => {
    if (!normalizedQuery) return todos;
    return todos.filter((t) => t.text.toLowerCase().includes(normalizedQuery));
  }, [todos, normalizedQuery]);

  const filteredPending = useMemo(() => {
    if (!normalizedQuery) return pendingTodos;
    return pendingTodos.filter((t) => t.text.toLowerCase().includes(normalizedQuery));
  }, [pendingTodos, normalizedQuery]);

  const filteredActivity = useMemo(() => {
    if (!normalizedQuery) return aiActivity;
    return aiActivity.filter((a) => a.text.toLowerCase().includes(normalizedQuery));
  }, [aiActivity, normalizedQuery]);

  /* ---------------- Theme + settings helpers ---------------- */

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === "light" ? "dark" : "light"));
  }, [setTheme]);

  const updateSetting = useCallback(
    (key, val) => {
      setSettings((prev) => ({ ...prev, [key]: val }));
    },
    [setSettings]
  );

  return (
    <div className="home-page" data-theme={theme}>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ConfettiBurst show={showConfetti} />

      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onClearSearch={() => setSearchQuery("")}
        settingsButtonRef={settingsButtonRef}
        onOpenSettings={() => setShowSettings(true)}
        profileRef={profileRef}
        showProfile={showProfile}
        onToggleProfile={() => setShowProfile((v) => !v)}
        onCloseProfile={() => setShowProfile(false)}
        streakCount={streakData.currentStreak}
        pdfCount={pdfs.length}
        quizCount={dashboardStats.quizCount}
        studyHours={dashboardStats.studyHours}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToast={addToast}
      />

      <div className="dashboard">
        <Sidebar activeKey={activeView} onNavigate={setActiveView} />

        <main className="main">
          {activeView === "home" ? (
            <>
              <WelcomeBanner quote={quote} />
              <TopStatCards
                pdfCount={pdfs.length}
                quizCount={dashboardStats.quizCount}
                studyHours={dashboardStats.studyHours}
                aiScore={dashboardStats.aiScore}
              />
              <WeeklyProgressChart data={weeklyChartData} />
              <UploadPDFCard onUpload={handlePDFUpload} />

              <div className="bottom-grid">
                <div>
                  <AIActivityFeed
                    items={filteredActivity}
                    loading={activityLoading}
                    hasSearchQuery={!!normalizedQuery}
                  />

                  <TodoList
                    todos={filteredTodos}
                    loading={todosLoading}
                    adding={todoAdding}
                    hasSearchQuery={!!normalizedQuery}
                    dragOverId={dragOverId}
                    onDragStart={handleTodoDragStart}
                    onDragOver={handleTodoDragOver}
                    onDragLeave={handleTodoDragLeave}
                    onDrop={handleTodoDrop}
                    onToggle={toggleTodo}
                    onRemove={removeTodo}
                    newTodoText={newTodoText}
                    onNewTodoTextChange={setNewTodoText}
                    newTodoPriority={newTodoPriority}
                    onNewTodoPriorityChange={setNewTodoPriority}
                    onAddTodo={addTodo}
                  />

                  <PendingTasks
                    todos={filteredPending}
                    loading={todosLoading}
                    hasSearchQuery={!!normalizedQuery}
                    onToggle={toggleTodo}
                    onRemove={removeTodo}
                  />
                </div>

                <div>
                  <CalendarCard
                    monthLabel={monthLabel}
                    year={year}
                    calendarDays={calendarDays}
                    todayDate={todayDate}
                    selectedCalendarDay={selectedCalendarDay}
                    onSelectDay={setSelectedCalendarDay}
                    selectedCalendarDateStr={selectedCalendarDateStr}
                    selectedDayFocusMinutes={selectedDayFocusMinutes}
                  />

                  <StudyStreakCard
                    streakData={streakData}
                    streakView={streakView}
                    onChangeView={setStreakView}
                    last7Days={last7Days}
                    monthlyHeatmap={monthlyHeatmap}
                  />

                  <PomodoroTimerCard
                    mode={mode}
                    cycleDisplay={cycleDisplay}
                    selectedMinutes={selectedMinutes}
                    onDurationChange={handleDurationChange}
                    minutes={minutes}
                    seconds={seconds}
                    progressDeg={progressDeg}
                    progressPct={progressPct}
                    sessionComplete={sessionComplete}
                    lastCompletedMode={lastCompletedMode}
                    isRunning={isRunning}
                    timeLeft={timeLeft}
                    onStart={startTimer}
                    onPause={pauseTimer}
                    onReset={resetTimer}
                    todaysFocusMinutes={formatFocusTime(todaysFocusMinutes) && todaysFocusMinutes}
                    sessionHistory={sessionHistory}
                  />
                </div>
              </div>
            </>
          ) :activeView === "pdfs" ? (
<MyPDFsCard
    pdfs={pdfs}
    isLoading={pdfsLoading}
    loadError={pdfsError}
    labels={labels}
    onCreateLabel={handleCreateLabel}
    onRemove={handleRemovePDF}
    onDownload={handleDownloadPDF}
    onUpdateLabels={handleUpdateLabels}
    onRemoveLabel={handleRemoveLabelFromPdf}
    onDeleteLabel={handleDeleteLabelEverywhere}
/>
          ) : activeView === "tutor" ? (
    <Tutor />
) : activeView === "summary" ? (
    <Summary />
) : activeView === "quiz" ? (
    <Quiz />
) : activeView === "analysis" ? (
    <MyAnalysis />
) : (
    <EmptyState
      title={NAV_LABELS[activeView] || activeView}
      message="This section is coming soon."
    />
  )}
</main>
      </div>

      <SettingsModal
        show={showSettings}
        onClose={() => setShowSettings(false)}
        modalRef={modalRef}
        settings={settings}
        onNotificationsToggle={handleNotificationsToggle}
        onUpdateSetting={updateSetting}
        selectedMinutes={selectedMinutes}
        onDurationChange={handleDurationChange}
        theme={theme}
        onSetTheme={setTheme}
      />
    </div>
  );
}