import React from "react";
import { FaHistory } from "react-icons/fa";

import {
  DURATION_OPTIONS,
  SESSIONS_BEFORE_LONG_BREAK,
  MODE_META,
} from "../../constants/dashboardConstants";

import {
  formatFocusTime,
  formatTimeOfDay,
} from "../../utils/Helpers"; // or "../../utils/helpers" if you renamed the file

export default function PomodoroTimer({
  mode,
  cycleDisplay,
  selectedMinutes,
  onDurationChange,
  minutes,
  seconds,
  progressDeg,
  progressPct,
  sessionComplete,
  lastCompletedMode,
  isRunning,
  timeLeft,
  onStart,
  onPause,
  onReset,
  todaysFocusMinutes,
  sessionHistory,
}) {
  return (
    <section className="card timer-card">
      <h2>
        {MODE_META[mode].emoji} {MODE_META[mode].label}
      </h2>

      <p className="timer-session-count">
        Session {cycleDisplay} / {SESSIONS_BEFORE_LONG_BREAK}
      </p>

      <div className="timer-options">
        <label htmlFor="focus-duration">Focus Duration</label>
        <select id="focus-duration" value={selectedMinutes} onChange={onDurationChange}>
          {DURATION_OPTIONS.map((mins) => (
            <option key={mins} value={mins}>
              {mins} Minutes
            </option>
          ))}
        </select>
      </div>

      <div
        className="timer-circle"
        style={{
          background: `conic-gradient(#4338ca ${progressDeg}deg, #e8e8ff 0deg)`,
        }}
      >
        <h1>
          {minutes}:{seconds}
        </h1>
        <span className="timer-pct">{progressPct}%</span>
      </div>

      {sessionComplete && (
        <p className="timer-complete-msg" role="status">
          {lastCompletedMode === "focus"
            ? "🎉 Session complete — take a break!"
            : "✅ Break's over — ready for another session?"}
        </p>
      )}

      <div className="timer-buttons">
        <button type="button" onClick={onStart} disabled={isRunning || timeLeft === 0}>
          Start
        </button>
        <button type="button" onClick={onPause} disabled={!isRunning}>
          Pause
        </button>
        <button type="button" onClick={onReset}>
          Reset
        </button>
      </div>

      <p className="timer-shortcut-hint">Space to start/pause · R to reset</p>

      <p className="today-focus-time">
        Today's Focus: <strong>{formatFocusTime(todaysFocusMinutes)}</strong>
      </p>

      <div className="session-history">
        <h3>
          <FaHistory /> Recent Sessions
        </h3>
        {sessionHistory.length === 0 ? (
          <p className="session-history-empty">No sessions logged yet today.</p>
        ) : (
          <ul>
            {sessionHistory.slice(0, 5).map((s) => (
              <li key={s.id}>
                <span>
                  {MODE_META[s.mode].emoji} {MODE_META[s.mode].label}
                </span>
                <span>{s.minutes}m</span>
                <span className="session-history-time">{formatTimeOfDay(s.completedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}