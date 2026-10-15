import React, { useState } from "react";
import {
  FaInbox,
  FaFileUpload,
  FaFileAlt,
  FaQuestionCircle,
  FaClipboardCheck,
  FaLayerGroup,
  FaUserTie,
  FaRobot,
} from "react-icons/fa";
import EmptyState from "../feedback/EmptyState";

const TYPE_ICONS = {
  upload: FaFileUpload,
  summary: FaFileAlt,
  quiz: FaQuestionCircle,
  quiz_completed: FaClipboardCheck,
  flashcards: FaLayerGroup,
  interview: FaUserTie,
  tutor: FaRobot,
};

function timeAgo(iso) {
  if (!iso) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

// How many items are visible before the user expands the list.
const VISIBLE_COUNT = 5;

export default function AIActivityFeed({ items, hasSearchQuery, loading }) {
  const [expanded, setExpanded] = useState(false);

  // While searching, show every match so nothing is hidden from the results.
  const showAll = expanded || hasSearchQuery;
  const visibleItems = showAll ? items : items.slice(0, VISIBLE_COUNT);
  const hiddenCount = items.length - VISIBLE_COUNT;

  return (
    <section className="card recent-card">
      <h2>🤖 AI Activity</h2>

      {loading ? (
        <p>Loading activity…</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FaInbox className="empty-state-icon" />}
          message={
            hasSearchQuery
              ? "No activity matches your search."
              : "No AI activity in the last 24 hours — upload a PDF to get started."
          }
        />
      ) : (
        <>
          {visibleItems.map((item) => {
            const Icon = TYPE_ICONS[item.type] || FaRobot;
            return (
              <div className="pdf-item" key={item.id}>
                <Icon />
                <span>{item.text}</span>
                <small style={{ marginLeft: "auto", opacity: 0.6 }}>
                  {timeAgo(item.created_at)}
                </small>
              </div>
            );
          })}

          {!hasSearchQuery && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              style={{
                marginTop: 8,
                background: "none",
                border: "none",
                color: "inherit",
                opacity: 0.8,
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              {expanded ? "Show less ▲" : `Show ${hiddenCount} more ▼`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
