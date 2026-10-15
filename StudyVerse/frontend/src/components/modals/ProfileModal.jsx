import React, { useEffect, useRef, useState } from "react";
import { FaTimes, FaUserCircle, FaCamera, FaEye, FaEyeSlash } from "react-icons/fa";
import { supabase } from "../../supabaseClient";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_MB = 2;
const MIN_PASSWORD_LENGTH = 6; // same rule as sign-up

/*
  "My Profile" popup.
    - shows name, username and email
    - lets the user change their profile picture (stored in Supabase Storage)
    - lets the user change their password

  A password can never be displayed: Supabase only stores a one-way hash of
  it, so nobody (not even you) can read it back. We show it masked and offer
  "Change password" instead.
*/
export default function ProfileModal({ show, onClose, account, onAccountChange, onToast }) {
  const fileRef = useRef(null);

  const [hasPassword, setHasPassword] = useState(true);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");

  // Google-only accounts have no password to show or change.
  useEffect(() => {
    if (!show) return;
    supabase.auth.getUser().then(({ data }) => {
      const providers = data?.user?.app_metadata?.providers || [];
      setHasPassword(providers.length === 0 || providers.includes("email"));
    });
  }, [show]);

  // Escape closes the popup
  useEffect(() => {
    if (!show) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [show, onClose]);

  function resetPwForm() {
    setShowPwForm(false);
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setShowPw(false);
    setPwError("");
  }

  function handleClose() {
    resetPwForm();
    onClose();
  }

  if (!show) return null;

  /* ---------------- Profile picture ---------------- */

  async function currentUserId() {
    const { data } = await supabase.auth.getUser();
    return data?.user?.id;
  }

  async function removeOldAvatars(userId, keepName) {
    const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId);
    const old = (files || [])
      .filter((f) => f.name !== keepName)
      .map((f) => `${userId}/${f.name}`);
    if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old);
  }

  async function handleAvatarPicked(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      onToast("Please choose an image file.", "error");
      return;
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      onToast(`Image must be smaller than ${MAX_AVATAR_MB} MB.`, "error");
      return;
    }

    setAvatarBusy(true);
    try {
      const userId = await currentUserId();
      if (!userId) throw new Error("Not logged in.");

      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const fileName = `avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(`${userId}/${fileName}`, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from(AVATAR_BUCKET)
        .getPublicUrl(`${userId}/${fileName}`);
      const url = urlData.publicUrl;

      const { error: metaError } = await supabase.auth.updateUser({
        data: { custom_avatar_url: url },
      });
      if (metaError) throw metaError;

      await removeOldAvatars(userId, fileName);

      onAccountChange({ avatar: url });
      onToast("Profile picture updated", "success");
    } catch (err) {
      console.error("Avatar upload failed:", err);
      onToast(err.message || "Could not update the profile picture.", "error");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleAvatarRemove() {
    setAvatarBusy(true);
    try {
      const userId = await currentUserId();
      if (!userId) throw new Error("Not logged in.");

      const { error } = await supabase.auth.updateUser({
        data: { custom_avatar_url: null },
      });
      if (error) throw error;

      await removeOldAvatars(userId, "");

      // Fall back to the Google picture if there is one, else the default icon.
      const { data } = await supabase.auth.getUser();
      const meta = data?.user?.user_metadata || {};
      onAccountChange({ avatar: meta.avatar_url || meta.picture || "" });
      onToast("Profile picture removed", "info");
    } catch (err) {
      console.error("Avatar remove failed:", err);
      onToast(err.message || "Could not remove the profile picture.", "error");
    } finally {
      setAvatarBusy(false);
    }
  }

  /* ---------------- Change password ---------------- */

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwError("");

    if (!currentPw) return setPwError("Enter your current password.");
    if (newPw.length < MIN_PASSWORD_LENGTH)
      return setPwError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (newPw === currentPw)
      return setPwError("New password must be different from the current one.");
    if (newPw !== confirmPw) return setPwError("New passwords do not match.");

    setPwBusy(true);
    try {
      // 1) Prove the person knows the current password.
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: account.email,
        password: currentPw,
      });
      if (verifyError) {
        setPwError("Current password is incorrect.");
        return;
      }

      // 2) Set the new one.
      const { error: updateError } = await supabase.auth.updateUser({ password: newPw });
      if (updateError) {
        setPwError(updateError.message || "Could not change the password.");
        return;
      }

      onToast("Password changed successfully", "success");
      resetPwForm();
    } catch (err) {
      console.error("Change password failed:", err);
      setPwError("Something went wrong. Please try again.");
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div
        className="modal-panel profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="profile-modal-title">My Profile</h2>
          <button type="button" className="icon-button" aria-label="Close profile" onClick={handleClose}>
            <FaTimes />
          </button>
        </div>

        <div className="modal-body">
          {/* ---- Avatar ---- */}
          <div className="pm-avatar-block">
            <div className="pm-avatar">
              {account.avatar ? (
                <img src={account.avatar} alt="Profile" referrerPolicy="no-referrer" />
              ) : (
                <FaUserCircle />
              )}
            </div>

            <div className="pm-avatar-actions">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleAvatarPicked}
              />
              <button
                type="button"
                className="btn-primary"
                disabled={avatarBusy}
                onClick={() => fileRef.current?.click()}
              >
                <FaCamera /> {avatarBusy ? "Saving…" : "Change photo"}
              </button>
              {account.avatar && (
                <button
                  type="button"
                  className="pm-link-btn"
                  disabled={avatarBusy}
                  onClick={handleAvatarRemove}
                >
                  Remove
                </button>
              )}
              <small>JPG or PNG, up to {MAX_AVATAR_MB} MB</small>
            </div>
          </div>

          {/* ---- Details ---- */}
          <div className="pm-field">
            <label>Name</label>
            <div className="pm-value">{account.name || "—"}</div>
          </div>

          <div className="pm-field">
            <label>Username</label>
            <div className="pm-value">{account.username ? `@${account.username}` : "—"}</div>
          </div>

          <div className="pm-field">
            <label>Email</label>
            <div className="pm-value">{account.email || "—"}</div>
          </div>

          <div className="pm-field">
            <label>Password</label>
            {hasPassword ? (
              <div className="pm-value pm-password-row">
                <span>••••••••</span>
                {!showPwForm && (
                  <button type="button" className="pm-link-btn" onClick={() => setShowPwForm(true)}>
                    Change password
                  </button>
                )}
              </div>
            ) : (
              <div className="pm-value pm-muted">
                You signed in with Google, so there is no password to change.
              </div>
            )}
          </div>

          {/* ---- Change password form ---- */}
          {hasPassword && showPwForm && (
            <form className="pm-pw-form" onSubmit={handlePasswordSubmit}>
              <input
                type={showPw ? "text" : "password"}
                placeholder="Current password"
                autoComplete="current-password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
              />
              <input
                type={showPw ? "text" : "password"}
                placeholder="New password"
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
              />
              <input
                type={showPw ? "text" : "password"}
                placeholder="Confirm new password"
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />

              <button type="button" className="pm-link-btn pm-show-toggle" onClick={() => setShowPw((v) => !v)}>
                {showPw ? <FaEyeSlash /> : <FaEye />} {showPw ? "Hide" : "Show"} passwords
              </button>

              {pwError && <p className="pm-error">{pwError}</p>}

              <div className="pm-pw-actions">
                <button type="button" className="pm-secondary-btn" onClick={resetPwForm} disabled={pwBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={pwBusy}>
                  {pwBusy ? "Updating…" : "Update password"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary" onClick={handleClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
