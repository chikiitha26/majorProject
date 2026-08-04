import React from "react";
import {
  FaFilePdf,
  FaBrain,
  FaStopwatch,
  FaAward,
} from "react-icons/fa";

export default function TopStatCards({
  pdfCount = 0,
  quizCount = 0,
  studyHours = "0h",
  aiScore = "—",
}) {
  const stats = [
    {
      key: "pdfs",
      icon: <FaFilePdf />,
      value: pdfCount,
      label: "PDFs Uploaded",
      color: "purple",
    },
    {
      key: "quizzes",
      icon: <FaBrain />,
      value: quizCount,
      label: "AI Quizzes",
      color: "blue",
    },
    {
      key: "hours",
      icon: <FaStopwatch />,
      value: studyHours,
      label: "Study Hours",
      color: "green",
    },
    {
      key: "score",
      icon: <FaAward />,
      value: aiScore,
      label: "AI Score",
      color: "orange",
    },
  ];

  return (
    <section className="stats">
      {stats.map((stat) => (
        <div className={`stat-card ${stat.color}`} key={stat.key}>
          <div className="stat-icon">{stat.icon}</div>

          <div className="stat-content">
            <h2>{stat.value}</h2>
            <p>{stat.label}</p>
          </div>
        </div>
      ))}
    </section>
  );
}