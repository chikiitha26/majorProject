import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../supabaseClient";
import ProfileModal from "../modals/ProfileModal";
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
  pdfCount = 0,
  quizCount = 0,
  studyHours = "0h",
  theme,
  onToggleTheme,
  onToast = () => {},
}) {
  const navigate = useNavigate();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [account, setAccount] = useState({
    name: "",
    username: "",
    email: "",
    avatar: "",
  });

  // Load the logged-in user's real details
  useEffect(() => {
    let active = true;

    const load = async () => {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (!user || !active) return;

      const meta = user.user_metadata || {};

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      setAccount({
        name: profile?.full_name || meta.full_name || meta.name || "Student",
        username: profile?.username || meta.username || "",
        email: user.email || "",
        avatar: meta.custom_avatar_url || meta.avatar_url || meta.picture || "",
      });
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    onCloseProfile();
    await supabase.auth.signOut();
    navigate("/", { replace: true });
  };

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
            {account.avatar ? (
              <img
                src={account.avatar}
                alt=""
                referrerPolicy="no-referrer"
                style={{ width: 28, height: 28, borderRadius: "50%" }}
              />
            ) : (
              <FaUserCircle className="profile-icon" />
            )}
          </button>

          {showProfile && (
            <div className="profile-dropdown">
              <div className="profile-dropdown-header">
                {account.avatar ? (
                  <img
                    src={account.avatar}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="profile-dropdown-avatar"
                    style={{ width: 44, height: 44, borderRadius: "50%" }}
                  />
                ) : (
                  <FaUserCircle className="profile-dropdown-avatar" />
                )}
                <div>
                  <h4>{account.name || "Student"}</h4>
                  {account.username && <p>@{account.username}</p>}
                  <p>{account.email}</p>
                </div>
              </div>

              <div className="profile-stats-grid">
                <div>
                  <strong>{studyHours}</strong>
                  <span>Study Hours</span>
                </div>
                <div>
                  <strong>{pdfCount}</strong>
                  <span>PDFs Uploaded</span>
                </div>
                <div>
                  <strong>{quizCount}</strong>
                  <span>Quizzes Done</span>
                </div>
                <div>
                  <strong>{streakCount}</strong>
                  <span>Day Streak</span>
                </div>
              </div>

              <ul className="profile-menu">
                <li
                  onClick={() => {
                    setShowProfileModal(true);
                    onCloseProfile();
                  }}
                >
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
                <li className="profile-menu-danger" onClick={handleLogout}>
                  <FaSignOutAlt /> Logout
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>

      <ProfileModal
        show={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        account={account}
        onAccountChange={(changes) => setAccount((prev) => ({ ...prev, ...changes }))}
        onToast={onToast}
      />
    </header>
  );
}