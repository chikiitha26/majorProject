import React from "react";
import {
  CONFETTI_PIECE_COUNT,
  CONFETTI_COLORS,
} from "../../constants/dashboardConstants";

export default function ConfettiBurst({ show }) {
  if (!show) return null;
  const pieces = Array.from({ length: CONFETTI_PIECE_COUNT });
  return (
    <div className="confetti-burst" aria-hidden="true">
      {pieces.map((_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${Math.random() * 100}%`,
            animationDelay: `${(Math.random() * 0.4).toFixed(2)}s`,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          }}
        />
      ))}
    </div>
  );
}