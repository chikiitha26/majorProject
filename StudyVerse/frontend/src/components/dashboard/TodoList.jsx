import React from "react";
import {
  FaClipboardList,
  FaGripVertical,
  FaPlus,
} from "react-icons/fa";

import EmptyState from "../feedback/EmptyState";

import { PRIORITY_META } from "../../constants/dashboardConstants";

export default function TodoList({
  todos,
  loading = false,
  adding = false,
  hasSearchQuery,
  dragOverId,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onToggle,
  onRemove,
  newTodoText,
  onNewTodoTextChange,
  newTodoPriority,
  onNewTodoPriorityChange,
  onAddTodo,
}) {
  return (
    <section className="card todo-card">
      <h2>✅ Today's Tasks</h2>

      {loading ? (
        <p className="todo-loading" role="status">Loading your tasks…</p>
      ) : todos.length === 0 ? (
        <EmptyState
          icon={<FaClipboardList className="empty-state-icon" />}
          message={
            hasSearchQuery ? "No tasks match your search." : "No tasks yet — add one below."
          }
        />
      ) : (
        todos.map((item) => (
          <div
            className={`todo-form todo-row ${dragOverId === item.id ? "drag-over" : ""}`}
            key={item.id}
            draggable
            onDragStart={() => onDragStart(item.id)}
            onDragOver={(e) => onDragOver(e, item.id)}
            onDragLeave={() => onDragLeave(item.id)}
            onDrop={() => onDrop(item.id)}
          >
            <span className="drag-handle" aria-hidden="true">
              <FaGripVertical />
            </span>
            <input
              type="checkbox"
              id={`todo-${item.id}`}
              checked={item.done}
              onChange={() => onToggle(item.id)}
            />
            <label
              htmlFor={`todo-${item.id}`}
              style={item.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}
            >
              {item.text}
            </label>
            <span
              className="priority-badge"
              style={{
                color: PRIORITY_META[item.priority].color,
                borderColor: PRIORITY_META[item.priority].color,
              }}
            >
              {PRIORITY_META[item.priority].label}
            </span>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              aria-label={`Remove task: ${item.text}`}
              className="todo-remove"
            >
              ✕
            </button>
          </div>
        ))
      )}

      <form onSubmit={onAddTodo} className="todo-form" style={{ marginTop: "0.5rem" }}>
        <input
          className="todo-input"
          type="text"
          value={newTodoText}
          onChange={(e) => onNewTodoTextChange(e.target.value)}
          placeholder="Add a task..."
        />
        <select
          className="priority-select"
          value={newTodoPriority}
          onChange={(e) => onNewTodoPriorityChange(e.target.value)}
          aria-label="Priority"
        >
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button type="submit" aria-label="Add task" disabled={adding || loading}>
          <FaPlus />
        </button>
      </form>
    </section>
  );
}