import React from "react";
import { FaCheckCircle, FaInbox } from "react-icons/fa";
import EmptyState from "../feedback/EmptyState";

export default function AIActivityFeed({ items, hasSearchQuery }) {
  return (
    <section className="card recent-card">
      <h2>🤖 AI Activity</h2>

      {items.length === 0 ? (
        <EmptyState
          icon={<FaInbox className="empty-state-icon" />}
          message={
            hasSearchQuery
              ? "No activity matches your search."
              : "No AI activity yet — upload a PDF to get started."
          }
        />
      ) : (
        items.map((item) => (
          <div className="pdf-item" key={item.id}>
            <FaCheckCircle />
            <span>{item.text}</span>
          </div>
        ))
      )}
    </section>
  );
}