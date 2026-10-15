import React, { useState } from "react";
import { supabase } from "../../supabaseClient";
import { useNavigate } from "react-router-dom";
import "./StudentAuthModal.css";

export default function StudentAuthModal({
  onClose,
  initialMode = "login",
  initialError = "",
}) {
  const navigate = useNavigate();

  const [mode, setMode] = useState(initialMode);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState(true);

  const [loading, setLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState(initialError);

  // ==========================================
  // CLEAR MESSAGES
  // ==========================================

  const clearMessages = () => {
    setError("");
    setMessage("");
  };

  // ==========================================
  // VALIDATE EMAIL
  // ==========================================

  const isValidEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  // ==========================================
  // LOGIN
  // ==========================================

  const handleLogin = async (e) => {
    e.preventDefault();

    clearMessages();

    if (!email.trim()) {
      setError("Please enter your email.");
      return;
    }

    if (!isValidEmail(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    try {
      setLoading(true);

      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password: password,
        });

      if (error) {
        throw error;
      }

      if (!data.user) {
        throw new Error("Login failed. Please try again.");
      }

      // Get user's profile
      const { data: profile, error: profileError } =
        await supabase
          .from("profiles")
          .select("*")
          .eq("id", data.user.id)
          .maybeSingle();

      if (profileError) {
        console.error(profileError);
      }

      console.log("Logged in user:", data.user);
      console.log("Profile:", profile);

      // Go to dashboard
      navigate("/home");

    } catch (err) {
      console.error("Login error:", err);

      setError(
        /not confirmed/i.test(err.message || "")
          ? "Please verify your email first. Check your inbox for the verification link."
          : err.message ||
              "Unable to login. Please check your email and password."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // CREATE ACCOUNT
  // ==========================================

  const handleRegister = async (e) => {
    e.preventDefault();

    clearMessages();

    // Full name
    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    // Username
    if (!username.trim()) {
      setError("Please choose a username.");
      return;
    }

    if (username.trim().length < 3) {
      setError("Username must contain at least 3 characters.");
      return;
    }

    // Email
    if (!email.trim()) {
      setError("Please enter your email.");
      return;
    }

    if (!isValidEmail(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    // Password
    if (!password) {
      setError("Please create a password.");
      return;
    }

    if (password.length < 6) {
      setError(
        "Password must contain at least 6 characters."
      );
      return;
    }

    // Confirm password
    if (!confirmPassword) {
      setError("Please confirm your password.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      // ------------------------------------------
      // Check username
      // ------------------------------------------

      const { data: existingUser, error: usernameError } =
        await supabase
          .from("profiles")
          .select("id")
          .eq("username", username.trim())
          .maybeSingle();

      if (usernameError) {
        console.error("Username check:", usernameError);
      }

      if (existingUser) {
        setError(
          "This username is already taken. Please choose another."
        );
        setLoading(false);
        return;
      }

      // ------------------------------------------
      // Create Supabase Auth account
      // ------------------------------------------

      const { data, error } =
        await supabase.auth.signUp({
          email: email.trim().toLowerCase(),

          password: password,

          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: fullName.trim(),
              username: username.trim(),

              // This is only profile metadata.
              // Database trigger decides actual role.
            },
          },
        });

      if (error) {
        throw error;
      }

      // Supabase returns a fake user with no identities when the
      // email is already registered.
      if (data.user && data.user.identities?.length === 0) {
        setError(
          "An account with this email already exists. Please sign in."
        );
        return;
      }

      // ------------------------------------------
      // Email confirmation enabled
      // ------------------------------------------

      if (data.user && !data.session) {
        setMessage(
          "Account created! We sent a verification link to your email. Click it to verify, then sign in."
        );

        setPassword("");
        setConfirmPassword("");

        return;
      }

      // ------------------------------------------
      // If email confirmation is disabled
      // ------------------------------------------

      if (data.user && data.session) {
        setMessage(
          "Account created successfully! Redirecting..."
        );

        setTimeout(() => {
          navigate("/home");
        }, 1000);
      }

    } catch (err) {
      console.error("Registration error:", err);

      setError(
        err.message ||
          "Unable to create account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // GOOGLE LOGIN
  // ==========================================

  // Google is for LOGIN only. The account must already have been
  // created with the registration form (name, username, email, password).
  // AuthCallback verifies this after Google returns.
  const handleGoogleLogin = async () => {
    clearMessages();

    try {
      setLoading(true);

      const { error } =
        await supabase.auth.signInWithOAuth({
          provider: "google",

          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: { prompt: "select_account" },
          },
        });

      if (error) {
        throw error;
      }

    } catch (err) {
      console.error("Google login error:", err);

      setError(
        err.message ||
          "Google login failed. Please try again."
      );

      setLoading(false);
    }
  };

  // ==========================================
  // FORGOT PASSWORD
  // ==========================================

  const handleForgotPassword = async () => {
    clearMessages();

    if (!email.trim()) {
      setError(
        "Enter your email address first, then click Forgot password."
      );
      return;
    }

    if (!isValidEmail(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    try {
      setLoading(true);

      const { error } =
        await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
          {
            redirectTo:
              `${window.location.origin}/reset-password`,
          }
        );

      if (error) {
        throw error;
      }

      setMessage(
        "Password reset instructions have been sent to your email."
      );

    } catch (err) {
      console.error("Reset password error:", err);

      setError(
        err.message ||
          "Unable to send password reset email."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // SWITCH MODE
  // ==========================================

  const switchMode = (newMode) => {
    clearMessages();

    setMode(newMode);

    setPassword("");
    setConfirmPassword("");
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="auth-overlay">

      <div className="auth-modal">

        {/* CLOSE */}
        <button
          className="auth-close"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>


        {/* LEFT SIDE */}
        <div className="auth-left">

          <div className="auth-brand">
            <div className="auth-brand-icon">
              <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
                <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
              </svg>
            </div>

            <span>StudyVerse</span>
          </div>


          <div className="auth-left-content">

            <div className="student-badge">
              <span>🎓</span>
              Student Portal
            </div>

            <h2>
              Learn smarter.
              <br />
              <span>Grow faster.</span>
            </h2>

            <p>
              Your personalized learning space for
              AI-powered study, collaboration and
              academic growth.
            </p>


            <div className="auth-benefits">

              <div>
                <span>✓</span>
                AI-powered learning tools
              </div>

              <div>
                <span>✓</span>
                Personalized study experience
              </div>

              <div>
                <span>✓</span>
                Quizzes, flashcards & AI tutor
              </div>

              <div>
                <span>✓</span>
                Track your learning progress
              </div>

            </div>

          </div>

        </div>


        {/* RIGHT SIDE */}
        <div className="auth-right">

          <div className="auth-heading">

            <h1>
              {mode === "login"
                ? "Welcome back"
                : "Create your account"}
            </h1>

            <p>
              {mode === "login"
                ? "Sign in to continue your learning journey."
                : "Join StudyVerse and start learning smarter."}
            </p>

          </div>


          {/* ERROR */}
          {error && (
            <div className="auth-alert auth-error">
              <span>!</span>
              {error}
            </div>
          )}


          {/* SUCCESS */}
          {message && (
            <div className="auth-alert auth-success">
              <span>✓</span>
              {message}
            </div>
          )}


          {mode === "login" && (
          <>
          {/* GOOGLE */}
          <button
            type="button"
            className="google-btn"
            onClick={handleGoogleLogin}
            disabled={loading}
          >

            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
            >
              <path
                fill="#4285F4"
                d="M21.35 12.23c0-.78-.07-1.53-.22-2.23H12v4.22h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.38z"
              />

              <path
                fill="#34A853"
                d="M12 21.99c2.63 0 4.84-.87 6.45-2.38l-3.14-2.45c-.87.58-1.98.92-3.31.92-2.54 0-4.69-1.72-5.46-4.03H3.29v2.53A9.74 9.74 0 0 0 12 21.99z"
              />

              <path
                fill="#FBBC05"
                d="M6.54 14.05a5.85 5.85 0 0 1 0-3.72V7.8H3.29a9.96 9.96 0 0 0 0 8.78l3.25-2.53z"
              />

              <path
                fill="#EA4335"
                d="M12 6.3c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.84 3.35 14.63 2.47 12 2.47a9.74 9.74 0 0 0-8.71 5.33l3.25 2.53C7.31 8.02 9.46 6.3 12 6.3z"
              />
            </svg>

            Sign in with Google

          </button>


          <div className="auth-divider">
            <span>or continue with email</span>
          </div>


          </>
          )}


          {/* LOGIN FORM */}
          {mode === "login" && (

            <form
              className="auth-form"
              onSubmit={handleLogin}
            >

              {/* EMAIL */}
              <div className="form-group">

                <label>Email address</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    @
                  </span>

                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) =>
                      setEmail(e.target.value)
                    }
                    autoComplete="email"
                  />

                </div>

              </div>


              {/* PASSWORD */}
              <div className="form-group">

                <div className="label-row">

                  <label>Password</label>

                  <button
                    type="button"
                    className="forgot-btn"
                    onClick={handleForgotPassword}
                  >
                    Forgot password?
                  </button>

                </div>


                <div className="input-wrapper">

                  <span className="input-icon">
                    🔒
                  </span>

                  <input
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    autoComplete="current-password"
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>

                </div>

              </div>


              {/* REMEMBER ME */}
              <label className="remember-row">

                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) =>
                    setRememberMe(e.target.checked)
                  }
                />

                <span>Remember me</span>

              </label>


              {/* LOGIN */}
              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >

                {loading
                  ? "Signing in..."
                  : "Sign In"}

                {!loading && (
                  <span>→</span>
                )}

              </button>


              {/* CREATE ACCOUNT */}
              <p className="switch-text">

                Don't have an account?

                <button
                  type="button"
                  onClick={() =>
                    switchMode("register")
                  }
                >
                  Create account
                </button>

              </p>

            </form>
          )}


          {/* REGISTER FORM */}
          {mode === "register" && (

            <form
              className="auth-form"
              onSubmit={handleRegister}
            >

              {/* FULL NAME */}
              <div className="form-group">

                <label>Full Name</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    👤
                  </span>

                  <input
                    type="text"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(e) =>
                      setFullName(e.target.value)
                    }
                    autoComplete="name"
                  />

                </div>

              </div>


              {/* USERNAME */}
              <div className="form-group">

                <label>Username</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    @
                  </span>

                  <input
                    type="text"
                    placeholder="Choose a username"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value)
                    }
                    autoComplete="username"
                  />

                </div>

              </div>


              {/* EMAIL */}
              <div className="form-group">

                <label>Email address</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    @
                  </span>

                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) =>
                      setEmail(e.target.value)
                    }
                    autoComplete="email"
                  />

                </div>

              </div>


              {/* PASSWORD */}
              <div className="form-group">

                <label>Password</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    🔒
                  </span>

                  <input
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    autoComplete="new-password"
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                  >
                    {showPassword
                      ? "Hide"
                      : "Show"}
                  </button>

                </div>

              </div>


              {/* CONFIRM PASSWORD */}
              <div className="form-group">

                <label>Confirm Password</label>

                <div className="input-wrapper">

                  <span className="input-icon">
                    🔒
                  </span>

                  <input
                    type={
                      showConfirmPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) =>
                      setConfirmPassword(
                        e.target.value
                      )
                    }
                    autoComplete="new-password"
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() =>
                      setShowConfirmPassword(
                        !showConfirmPassword
                      )
                    }
                  >
                    {showConfirmPassword
                      ? "Hide"
                      : "Show"}
                  </button>

                </div>

              </div>


              {/* REGISTER */}
              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >

                {loading
                  ? "Creating account..."
                  : "Create Account"}

                {!loading && (
                  <span>→</span>
                )}

              </button>


              {/* LOGIN */}
              <p className="switch-text">

                Already have an account?

                <button
                  type="button"
                  onClick={() =>
                    switchMode("login")
                  }
                >
                  Sign in
                </button>

              </p>

            </form>
          )}


          <div className="auth-security">

            <span>🔐</span>

            Your account is securely protected
            by Supabase Authentication.

          </div>

        </div>

      </div>

    </div>
  );
}