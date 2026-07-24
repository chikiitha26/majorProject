import React from "react";
import { FaCalendarCheck } from "react-icons/fa";

import { WEEKDAY_LABELS } from "../../constants/dashboardConstants";

import {
  formatShortDate,
  formatFocusTime,
} from "../../utils/Helpers"; // change to "../../utils/helpers" if you renamed the file
export default function CalendarCard({
  monthLabel,
  year,
  calendarDays,
  todayDate,
  selectedCalendarDay,
  onSelectDay,
  selectedCalendarDateStr,
  selectedDayFocusMinutes,
}) {
  return (
    <section className="card">
      <h2>
        📅 {monthLabel} {year}
      </h2>

      <div className="calendar">
        {WEEKDAY_LABELS.map((day) => (
          <div key={day} className="calendar-day">
            {day}
          </div>
        ))}

        {calendarDays.map((day, index) => (
          <span
            key={index}
            className={`${day === todayDate ? "today" : ""} ${
              day === selectedCalendarDay ? "selected" : ""
            }`}
            onClick={() => day && onSelectDay(day)}
            style={{ cursor: day ? "pointer" : "default" }}
          >
            {day || ""}
          </span>
        ))}
      </div>

      <p className="calendar-day-detail">
        <FaCalendarCheck className="calendar-day-detail-icon" />
        {formatShortDate(selectedCalendarDateStr)}:{" "}
        <strong>
          {selectedDayFocusMinutes > 0
            ? `${formatFocusTime(selectedDayFocusMinutes)} focused`
            : "No focus logged"}
        </strong>
      </p>
    </section>
  );
}