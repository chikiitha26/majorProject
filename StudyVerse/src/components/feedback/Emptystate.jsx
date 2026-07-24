import React from "react";

export default function EmptyState({ icon, message }) {
  return (
    <div className="empty-state">
      {icon}
      <p>{message}</p>
    </div>
  );
}