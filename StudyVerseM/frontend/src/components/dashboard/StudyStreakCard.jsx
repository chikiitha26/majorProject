import React from "react";
import { FaFire } from "react-icons/fa";
import {
  formatShortDate,
  formatFocusTime,
} from "../../utils/helpers";

export default function StudyStreakCard({
  streakData,
  streakView,
  onChangeView,
  last7Days,
  monthlyHeatmap,
}) {
  return (
    <section className="card streak-card">
      <div className="streak-header">
        <h2>
          <FaFire className="streak-flame" /> Study Streak
        </h2>
        <div className="streak-view-toggle">
          <button
            type="button"
            className={streakView === "week" ? "active" : ""}
            onClick={() => onChangeView("week")}
          >
            Week
          </button>
          <button
            type="button"
            className={streakView === "month" ? "active" : ""}
            onClick={() => onChangeView("month")}
          >
            Month
          </button>
        </div>
      </div>

      <div className="streak-numbers">
        <div>
          <strong>{streakData.currentStreak}</strong>
          <span>Current Streak</span>
        </div>
        <div>
          <strong>{streakData.bestStreak}</strong>
          <span>Best Streak</span>
        </div>
      </div>

      {streakView === "week" ? (
        <div className="streak-week">
          {last7Days.map((d) => (
            <div
              key={d.dateStr}
              className={`streak-day ${d.done ? "done" : ""} ${d.isToday ? "is-today" : ""}`}
            >
              <span className="streak-check">{d.done ? "✔" : "·"}</span>
              <span className="streak-label">{d.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="streak-heatmap" role="img" aria-label="Last 35 days study heatmap">
          {monthlyHeatmap.map((d) => (
            <span
              key={d.dateStr}
              className={`heatmap-cell ${d.done ? "done" : ""}`}
              title={`${formatShortDate(d.dateStr)}: ${
                d.minutes > 0 ? formatFocusTime(d.minutes) : "No focus logged"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}