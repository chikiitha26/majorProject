import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import "./Login.css";
import StudentAuthModal from "./StudentAuthModal";

export default function Login() {
  const location = useLocation();
  const authError = location.state?.authError || "";

  // Open the modal automatically if we were sent back with an auth error
  const [showStudentAuth, setShowStudentAuth] = useState(!!authError);

  return (
    <div className="sv-page">
      {showStudentAuth && (
        <StudentAuthModal
          onClose={() => setShowStudentAuth(false)}
          initialMode={location.state?.authMode || "login"}
          initialError={authError}
        />
      )}
      {/* Header */}
      <header className="sv-header">
        <div className="sv-logo">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4338ca" strokeWidth="2">
            <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
            <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
          </svg>
          <span>StudyVerse</span>
        </div>
        <button className="sv-signin-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
          </svg>
          Sign In
        </button>
      </header>

      {/* Hero */}
      <main className="sv-hero-wrap">
        {/* Decorative pastel blobs / corner patches */}
        <div className="blob blob-left" />
        <div className="blob blob-right" />
        <div className="dots dots-left" />
        <div className="dots dots-right" />
        <div className="ring ring-left" />
        <div className="circle circle-1" />
        <div className="circle circle-2" />
        <div className="circle circle-3" />
        <div className="circle circle-4" />
        <div className="circle circle-5" />
        <div className="circle circle-6" />
        <div className="circle circle-7" />
        <div className="circle circle-8" />
        <div className="circle circle-9" />
        <div className="circle circle-10" />
        <div className="circle circle-11" />
        <div className="circle circle-12" />

        <section className="sv-hero">
          <h1 className="sv-title">
            One Study Space.
            <br />
            <span className="sv-title-accent">Endless Possibilities.</span>
          </h1>
          <p className="sv-subtitle">
            Personalized learning. Collaborative studying. Smarter outcomes.
          </p>

          <div className="sv-cards">
            <div className="sv-card">
              <div className="sv-icon sv-icon-student">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="2">
                  <path d="M22 10 12 5 2 10l10 5 10-5Z" />
                  <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
                </svg>
              </div>
              <h3>Student</h3>
              <p>Access your AI tutor, quizzes, study groups and rewards.</p>
             <button
  className="sv-btn sv-btn-dark"
  onClick={() => setShowStudentAuth(true)}
>
  Login as Student <span className="arrow">→</span>
</button>
            </div>

            <div className="sv-card">
              <div className="sv-icon sv-icon-admin">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="2">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
                </svg>
              </div>
              <h3>Admin</h3>
              <p>Manage students, courses, analytics and reports.</p>
              <button className="sv-btn sv-btn-dark">
                Login as Admin <span className="arrow">→</span>
              </button>
            </div>
          </div>
        </section>

        {/* Why Choose */}
        <section className="sv-why" id="features">
          <h2>
            Why Choose StudyVerse?
            <span className="sv-why-underline" />
          </h2>

          <div className="sv-features">
            {features.map((f) => (
              <div className="sv-feature" key={f.title}>
                <div className={`sv-feature-icon ${f.bg}`}>{f.icon}</div>
                <div>
                  <h4>{f.title}</h4>
                  <p>{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="sv-footer">
        <div className="sv-footer-inner">
          <div className="sv-footer-brand">
            <div className="sv-logo">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4338ca" strokeWidth="2">
                <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
                <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
              </svg>
              <span>StudyVerse</span>
            </div>
            <p>AI-Powered Personalized &amp; Collaborative Learning Platform</p>
          </div>

          <div className="sv-footer-col">
            <h5>Quick Links</h5>
            <a href="#">About Us</a>
            <a href="#features">Features</a>
            <a href="#">Contact</a>
          </div>

          <div className="sv-footer-col">
            <h5>Support</h5>
            <a href="#">Help Center</a>
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
          </div>
        </div>
        <div className="sv-footer-bottom">© 2026 StudyVerse. All rights reserved.</div>
      </footer>
    </div>
  );
}

const features = [
  {
    title: "AI Tutor",
    desc: "Get instant explanations, summaries, and personalized learning support 24/7.",
    bg: "bg-blue",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <path d="M9 3a4 4 0 0 0-4 4 3 3 0 0 0-1 5.8 4 4 0 0 0 4 5.2h1V3Z" />
        <path d="M15 3a4 4 0 0 1 4 4 3 3 0 0 1 1 5.8 4 4 0 0 1-4 5.2h-1V3Z" />
      </svg>
    ),
  },
  {
    title: "Focus Rooms",
    desc: "Create distraction-free study rooms and collaborate in real-time.",
    bg: "bg-green",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <rect x="2" y="6" width="14" height="12" rx="2" />
        <path d="M16 10l6-3v10l-6-3Z" />
      </svg>
    ),
  },
  {
    title: "Personalized Learning",
    desc: "Receive AI-powered study plans tailored to your needs and learning style.",
    bg: "bg-yellow",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <path d="M22 10 12 5 2 10l10 5 10-5Z" />
        <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
      </svg>
    ),
  },
  {
    title: "AI Quizzes",
    desc: "Generate smart quizzes instantly and test your understanding.",
    bg: "bg-red",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  {
    title: "Mock Interviews",
    desc: "Practice with AI-driven mock interviews and get feedback to ace real placements.",
    bg: "bg-purple",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
        <circle cx="9.5" cy="9.5" r="1.6" />
        <path d="M14 8.5h4" />
        <path d="M14 11h4" />
      </svg>
    ),
  },
  {
    title: "Progress Analytics",
    desc: "Track your performance with detailed analytics and stay ahead.",
    bg: "bg-blue2",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth="1.8">
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    ),
  },
];