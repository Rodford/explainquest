"use client";

import { useState, type FormEvent } from "react";
import {
  signIn as defaultSignIn,
  signUp as defaultSignUp,
  type AuthDeps,
  type AuthResult,
  type AuthUser,
  type Credentials,
} from "@/lib/auth-client";

// Sign-in / sign-up form (EXQ-105), wired to the EXQ-104 session layer.
// signInImpl/signUpImpl are injectable so the demo page and tests can drive it
// with mocks; by default it calls the real auth-client functions. authDeps is
// passed straight through (the demo supplies a mock fetch + session client).

type Mode = "sign-in" | "sign-up";

type Props = {
  initialMode?: Mode;
  onAuthenticated?: (user: AuthUser) => void;
  signInImpl?: (creds: Credentials, deps?: AuthDeps) => Promise<AuthResult>;
  signUpImpl?: (creds: Credentials, deps?: AuthDeps) => Promise<AuthResult>;
  authDeps?: AuthDeps;
};

// Mirrors signUpSchema (password min 12). Sign-in only needs a non-empty value.
const MIN_SIGNUP_PASSWORD = 12;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthForm({
  initialMode = "sign-in",
  onAuthenticated,
  signInImpl = defaultSignIn,
  signUpImpl = defaultSignUp,
  authDeps,
}: Props) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  const isSignUp = mode === "sign-up";

  function clearMessages() {
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);
    setPendingMessage(null);
  }

  function switchMode() {
    setMode(isSignUp ? "sign-in" : "sign-up");
    clearMessages();
  }

  // Client-side validation mirroring the server schemas, so missing/invalid
  // values show inline before a round trip.
  function validate(): boolean {
    let ok = true;
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError("Enter your email.");
      ok = false;
    } else if (trimmedEmail.length > 254 || !EMAIL_RE.test(trimmedEmail)) {
      setEmailError("Enter a valid email address.");
      ok = false;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError("Enter your password.");
      ok = false;
    } else if (password.length > 128) {
      setPasswordError("Password is too long.");
      ok = false;
    } else if (isSignUp && password.length < MIN_SIGNUP_PASSWORD) {
      setPasswordError(`Use at least ${MIN_SIGNUP_PASSWORD} characters.`);
      ok = false;
    } else {
      setPasswordError(null);
    }

    return ok;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return; // guard against double submit
    setFormError(null);
    setPendingMessage(null);
    if (!validate()) return;

    setSubmitting(true);
    const creds: Credentials = { email: email.trim(), password };
    const run = isSignUp ? signUpImpl : signInImpl;
    const result = await run(creds, authDeps);
    setSubmitting(false);

    if (result.ok) {
      if (result.status === "active") {
        onAuthenticated?.(result.user);
        return;
      }
      setPendingMessage(result.message); // confirmation required, etc.
      return;
    }

    if (result.kind === "validation" && result.fieldErrors) {
      setEmailError(result.fieldErrors.email?.[0] ?? null);
      setPasswordError(result.fieldErrors.password?.[0] ?? null);
      return;
    }
    setFormError(result.message);
  }

  return (
    <section className="panel auth-form">
      <h1>{isSignUp ? "Create your account" : "Sign in"}</h1>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="auth-email">Email</label>
        <input
          id="auth-email"
          type="email"
          autoComplete="email"
          value={email}
          disabled={submitting}
          aria-invalid={emailError ? true : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
        {emailError && <p className="error-message">{emailError}</p>}

        <label htmlFor="auth-password">Password</label>
        <input
          id="auth-password"
          type="password"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          value={password}
          disabled={submitting}
          aria-invalid={passwordError ? true : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        {passwordError && <p className="error-message">{passwordError}</p>}
        {isSignUp && !passwordError && (
          <p className="muted">At least {MIN_SIGNUP_PASSWORD} characters.</p>
        )}

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting && <span className="explain-spinner" aria-hidden="true" />}
          {submitting
            ? isSignUp
              ? "Creating account..."
              : "Signing in..."
            : isSignUp
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      {pendingMessage && (
        <div role="status" className="auth-pending">
          {pendingMessage}
        </div>
      )}
      {formError && (
        <div role="alert" className="explain-alert">
          {formError}
        </div>
      )}

      <p className="auth-switch">
        {isSignUp ? "Already have an account?" : "Need an account?"}{" "}
        <button type="button" className="auth-link" onClick={switchMode} disabled={submitting}>
          {isSignUp ? "Sign in" : "Create one"}
        </button>
      </p>
    </section>
  );
}