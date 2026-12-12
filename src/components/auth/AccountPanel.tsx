"use client";

import { useEffect, useState } from "react";
import {
  getSessionUser as defaultGetSessionUser,
  signOut as defaultSignOut,
  type AuthDeps,
  type AuthUser,
} from "@/lib/auth-client";
import AuthForm from "@/components/auth/AuthForm";

// Session-aware wrapper (EXQ-105). On mount it reads the current session, so a
// page refresh reflects the signed-in state. When signed in it shows the account
// and a Sign out control; otherwise it renders the AuthForm.

type Props = {
  getSessionUserImpl?: (deps?: AuthDeps) => Promise<AuthUser | null>;
  signOutImpl?: (deps?: AuthDeps) => Promise<{ ok: boolean; message?: string }>;
  authDeps?: AuthDeps;
};

export default function AccountPanel({
  getSessionUserImpl = defaultGetSessionUser,
  signOutImpl = defaultSignOut,
  authDeps,
}: Props) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  // Check the session once when the panel mounts (this is what makes a refresh
  // reflect the authenticated session).
  useEffect(() => {
    let active = true;
    getSessionUserImpl(authDeps).then((u) => {
      if (active) {
        setUser(u);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOutImpl(authDeps);
    setSigningOut(false);
    setUser(null);
  }

  if (loading) {
    return (
      <section className="panel">
        <p>Loading your session...</p>
      </section>
    );
  }

  if (user) {
    return (
      <section className="panel auth-account">
        <h1>Your account</h1>
        <p>
          Signed in as <strong>{user.email ?? "your account"}</strong>.
        </p>
        <button type="button" className="btn-secondary" onClick={handleSignOut} disabled={signingOut}>
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
      </section>
    );
  }

  return <AuthForm onAuthenticated={setUser} authDeps={authDeps} />;
}