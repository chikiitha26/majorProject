import React from "react";
import {
  FaHome,
  FaRobot,
  FaClipboardList,
  FaFilePdf,
  FaFileAlt,
  FaBrain,
  FaMicrophone,
  FaUsers,
  FaChartLine,
} from "react-icons/fa";

const NAV_ITEMS = [
  { key: "home", icon: <FaHome />, label: "Home" },
  { key: "tutor", icon: <FaRobot />, label: "AI Tutor" },
  { key: "quiz", icon: <FaClipboardList />, label: "AI Quiz" },
  { key: "pdfs", icon: <FaFilePdf />, label: "My PDFs" },
  { key: "summary", icon: <FaFileAlt />, label: "Summary" },
  { key: "flashcards", icon: <FaBrain />, label: "Flashcards" },
  { key: "interview", icon: <FaMicrophone />, label: "Mock Interview" },
  { key: "rooms", icon: <FaUsers />, label: "Focus Rooms" },
  { key: "analysis", icon: <FaChartLine />, label: "My Analysis" },
];

export default function Sidebar({ activeKey = "home", onNavigate }) {
  return (
    <aside className="sidebar">
      <h3>Workspace</h3>
      <ul>
        {NAV_ITEMS.map((item) => (
          <li
            key={item.key}
            className={item.key === activeKey ? "active" : ""}
            onClick={() => onNavigate && onNavigate(item.key)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate && onNavigate(item.key);
              }
            }}
          >
            {item.icon}
            {item.label}
          </li>
        ))}
      </ul>
    </aside>
  );
}