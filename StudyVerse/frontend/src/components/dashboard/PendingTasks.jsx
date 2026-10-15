import React from "react";
import { FaClipboardCheck } from "react-icons/fa";

import EmptyState from "../feedback/EmptyState";

import { PRIORITY_META } from "../../constants/dashboardConstants";

// "2026-10-05" -> "5 Oct"  (built from parts so timezones can't shift the day)
function formatDueDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

/*
  Tasks that weren't finished on their day.
  - No "add" form: nothing can be added here.
  - Tick a task to mark it completed.
  - The delete button only works once the task is completed.
*/
export default function PendingTasks({
  todos,
  loading = false,
  hasSearchQuery,
  onToggle,
  onRemove,
}) {
  return (
    <section className="card todo-card pending-card">
      <h2>⏳ Pending Tasks</h2>

      {loading ? (
        <p className="todo-loading" role="status">Loading pending tasks…</p>
      ) : todos.length === 0 ? (
        <EmptyState
          icon={<FaClipboardCheck className="empty-state-icon" />}
          message={
            hasSearchQuery
              ? "No pending tasks match your search."
              : "Nothing pending — you're all caught up!"
          }
        />
      ) : (
        todos.map((item) => {
          const meta = PRIORITY_META[item.priority] || PRIORITY_META.medium;

          return (
            <div className="todo-form todo-row" key={item.id}>
              <input
                type="checkbox"
                id={`pending-${item.id}`}
                checked={item.done}
                onChange={() => onToggle(item.id)}
              />
              <label
                htmlFor={`pending-${item.id}`}
                style={item.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}
              >
                {item.text}
              </label>
              <span className="pending-date" title="Date this task was planned for">
                {formatDueDate(item.due_date)}
              </span>
              <span
                className="priority-badge"
                style={{ color: meta.color, borderColor: meta.color }}
              >
                {meta.label}
              </span>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                disabled={!item.done}
                title={item.done ? "Delete task" : "Complete this task to delete it"}
                aria-label={`Remove pending task: ${item.text}`}
                className="todo-remove"
              >
                ✕
              </button>
            </div>
          );
        })
      )}
    </section>
  );
}
