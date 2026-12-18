// app/login/page.js
"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { login, signup } from "./actions";
import DesktopQrLogin from "@/components/DesktopQrLogin";

function LoginForm() {
  const searchParams = useSearchParams();
  // ?signup=artist (sent by /submit) opens sign-up with Artist preselected.
  const artistSignup = searchParams.get("signup") === "artist";
  const [isLoginMode, setIsLoginMode] = useState(!artistSignup);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");
    setNotice("");

    const formData = new FormData(e.currentTarget);

    // Call the respective server action based on the current mode
    const result = isLoginMode 
      ? await login(formData) 
      : await signup(formData);

    // If the action returns an object with an error, display it. 
    // Otherwise, the server action automatically redirects the user.
    if (result?.error) {
      setErrorMessage(result.error);
      setLoading(false);
    } else if (result?.message) {
      setNotice(result.message);
      setLoading(false);
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        .auth-shell {
          background-color: transparent;
          color: var(--wom-bright-white);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }

        .auth-card {
          background: var(--glass-fill);
          -webkit-backdrop-filter: var(--glass-filter);
          backdrop-filter: var(--glass-filter);
          box-shadow: var(--glass-shadow);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: var(--radius-lg);
          padding: 50px 40px;
          width: 100%;
          max-width: 450px;
          box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        }

        .auth-layout {
          width: 100%;
          max-width: 930px;
          display: flex;
          align-items: flex-start;
          justify-content: center;
          gap: 20px;
        }

        @media (max-width: 700px) {
          .auth-layout { flex-direction: column; align-items: center; }
          .auth-card { padding: 32px 24px; }
        }

        .auth-header {
          text-align: center;
          margin-bottom: 30px;
        }

        .auth-header h1 {
          font-size: 2rem;
          margin: 0 0 10px 0;
          color: var(--wom-bright-white);
        }

        .auth-header p {
          color: var(--wom-metallic-silver);
          margin: 0;
          font-size: 1rem;
        }

        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 0.9rem;
          font-weight: bold;
          color: var(--wom-metallic-silver);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .form-input {
          background: var(--glass-inset);
          border: 1px solid rgba(255,255,255,0.1);
          color: var(--wom-bright-white);
          padding: 14px;
          border-radius: var(--radius-sm);
          font-size: 1rem;
          transition: border-color 0.2s;
        }

        .form-input:focus {
          outline: none;
          border-color: var(--wom-cyan-blue);
        }

        .submit-btn {
          background-color: var(--wom-cyan-blue);
          color: var(--wom-jet-black);
          border: none;
          padding: 16px;
          font-size: 1.1rem;
          font-weight: bold;
          border-radius: var(--radius-sm);
          cursor: pointer;
          margin-top: 10px;
          transition: opacity 0.2s;
        }

        .submit-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .error-msg {
          background-color: rgba(229, 9, 20, 0.1);
          color: #ff4d4d;
          border: 1px solid rgba(229, 9, 20, 0.2);
          padding: 12px;
          border-radius: var(--radius-sm);
          text-align: center;
          font-size: 0.9rem;
          margin-bottom: 20px;
        }

        .toggle-mode {
          text-align: center;
          margin-top: 25px;
          font-size: 0.95rem;
          color: var(--wom-metallic-silver);
        }

        .toggle-btn {
          background: none;
          border: none;
          color: var(--wom-cyan-blue);
          font-weight: bold;
          cursor: pointer;
          padding: 0 5px;
          font-size: 0.95rem;
        }
        
        .toggle-btn:hover {
          text-decoration: underline;
        }
      `}} />

      <main className="auth-shell">
        <div className="auth-layout">
        <div className="auth-card">
          <header className="auth-header">
            <h1>{isLoginMode ? "Welcome Back" : "Join the Network"}</h1>
            <p>{isLoginMode ? "Sign in to access your Artist Hub." : "Create an account to submit your work."}</p>
          </header>

          {errorMessage && (
            <div className="error-msg">{errorMessage}</div>
          )}
          {notice && <div role="status" className="error-msg">{notice}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            <input type="hidden" name="next" value={searchParams.get("next") || "/shows"} />
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input 
                id="email"
                type="email" 
                name="email"
                className="form-input" 
                placeholder="artist@example.com"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input 
                id="password"
                type="password" 
                name="password"
                className="form-input" 
                placeholder="••••••••"
                required
              />
            </div>

            {!isLoginMode && <div className="form-group">
              <label htmlFor="role">Account type</label>
              <select id="role" name="role" className="form-input" defaultValue={artistSignup ? "artist" : "user"}>
                <option value="user">Viewer</option>
                <option value="artist">Artist</option>
              </select>
            </div>}

            <button 
              type="submit" 
              className="submit-btn" 
              disabled={loading}
            >
              {loading 
                ? "Authenticating..." 
                : (isLoginMode ? "Sign In" : "Create Account")
              }
            </button>
          </form>

          <div className="toggle-mode">
            {isLoginMode ? "Don't have an account?" : "Already have an account?"}
            <button 
              className="toggle-btn"
              onClick={() => {
                setIsLoginMode(!isLoginMode);
                setErrorMessage("");
                setNotice("");
              }}
            >
              {isLoginMode ? "Sign Up" : "Log In"}
            </button>
          </div>

        </div>
        {searchParams.get("mode") !== "quick" && <DesktopQrLogin next={searchParams.get("next") || "/shows"} />}
        </div>
      </main>
    </>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<main className="auth-shell" />}><LoginForm /></Suspense>;
}