import React from "react";
import {
  FaSearch,
  FaTimes,
  FaCog,
  FaBell,
  FaUserCircle,
  FaTrophy,
  FaMoon,
  FaSun,
  FaSignOutAlt,
} from "react-icons/fa";

export default function Header({
  searchQuery,
  onSearchChange,
  onClearSearch,
  settingsButtonRef,
  onOpenSettings,
  profileRef,
  showProfile,
  onToggleProfile,
  onCloseProfile,
  streakCount,
  theme,
  onToggleTheme,
}) {
  return (
    <header className="home-header">
      <div className="logo">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4338ca" strokeWidth="2">
          <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
          <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
        </svg>
        <span>StudyVerse</span>
      </div>

      <div className="search-box">
        <FaSearch />
        <input
          placeholder="Search PDFs, quizzes, tasks..."
          aria-label="Search PDFs, quizzes, and tasks"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {searchQuery && (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={onClearSearch}
          >
            <FaTimes />
          </button>
        )}
      </div>

      <div className="header-right">
        <button
          type="button"
          className="icon-button"
          aria-label="Settings"
          ref={settingsButtonRef}
          onClick={onOpenSettings}
        >
          <FaCog className="header-icon" />
        </button>

        <button type="button" className="icon-button" aria-label="Notifications">
          <FaBell className="header-icon" />
        </button>

        <div className="profile-wrap" ref={profileRef}>
          <button
            type="button"
            className="icon-button"
            aria-label="Profile"
            aria-expanded={showProfile}
            onClick={onToggleProfile}
          >
            <FaUserCircle className="profile-icon" />
          </button>

          {showProfile && (
            <div className="profile-dropdown">
              <div className="profile-dropdown-header">
                <FaUserCircle className="profile-dropdown-avatar" />
                <div>
                  <h4>John Doe</h4>
                  <p>john@gmail.com</p>
                  <p className="profile-meta">Semester 5 · Computer Science</p>
                </div>
              </div>

              <div className="profile-stats-grid">
                <div>
                  <strong>94h</strong>
                  <span>Study Hours</span>
                </div>
                <div>
                  <strong>12</strong>
                  <span>PDFs Uploaded</span>
                </div>
                <div>
                  <strong>38</strong>
                  <span>Quizzes Done</span>
                </div>
                <div>
                  <strong>{streakCount}</strong>
                  <span>Day Streak</span>
                </div>
              </div>

              <ul className="profile-menu">
                <li>
                  <FaUserCircle /> My Profile
                </li>
                <li>
                  <FaTrophy /> Achievements
                </li>
                <li
                  onClick={() => {
                    onOpenSettings();
                    onCloseProfile();
                  }}
                >
                  <FaCog /> Settings
                </li>
                <li className="profile-menu-toggle">
                  {theme === "dark" ? <FaMoon /> : <FaSun />}
                  <span>Dark Mode</span>
                  <button
                    type="button"
                    className={`toggle-switch ${theme === "dark" ? "on" : ""}`}
                    aria-label="Toggle dark mode"
                    onClick={onToggleTheme}
                  >
                    <span className="toggle-knob" />
                  </button>
                </li>
                <li className="profile-menu-danger">
                  <FaSignOutAlt /> Logout
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}