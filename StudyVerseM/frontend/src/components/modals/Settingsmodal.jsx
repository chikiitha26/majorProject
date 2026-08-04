import React from "react";
import { FaTimes, FaSun, FaMoon } from "react-icons/fa";

import { DURATION_OPTIONS } from "../../constants/dashboardConstants";

export default function SettingsModal({
  show,
  onClose,
  modalRef,
  settings,
  onNotificationsToggle,
  onUpdateSetting,
  selectedMinutes,
  onDurationChange,
  theme,
  onSetTheme,
}) {
  if (!show) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="settings-modal-title">Settings</h2>
          <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}>
            <FaTimes />
          </button>
        </div>

        <div className="modal-body">
          <label className="settings-row">
            <span>Enable Notifications</span>
            <input type="checkbox" checked={settings.notifications} onChange={onNotificationsToggle} />
          </label>

          <label className="settings-row">
            <span>Alarm Sound</span>
            <input
              type="checkbox"
              checked={settings.alarmSound}
              onChange={(e) => onUpdateSetting("alarmSound", e.target.checked)}
            />
          </label>

          <label className="settings-row">
            <span>Auto Break</span>
            <input
              type="checkbox"
              checked={settings.autoBreak}
              onChange={(e) => onUpdateSetting("autoBreak", e.target.checked)}
            />
          </label>

          <label className="settings-row">
            <span>Timer Duration</span>
            <select value={selectedMinutes} onChange={onDurationChange}>
              {DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins} min
                </option>
              ))}
            </select>
          </label>

          <label className="settings-row">
            <span>Language</span>
            <select value={settings.language} onChange={(e) => onUpdateSetting("language", e.target.value)}>
              <option>English</option>
              <option>Hindi</option>
              <option>Spanish</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Theme</span>
            <div className="theme-choice">
              <button type="button" className={theme === "light" ? "active" : ""} onClick={() => onSetTheme("light")}>
                <FaSun /> Light
              </button>
              <button type="button" className={theme === "dark" ? "active" : ""} onClick={() => onSetTheme("dark")}>
                <FaMoon /> Dark
              </button>
            </div>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary" onClick={onClose}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}