"use client";

import { useMemo, useState } from "react";
import ScreenLinks from "@/components/ScreenLinks";
import AccountPanel from "@/components/auth/AccountPanel";
import {
  makeMockAuthFetch,
  makeMockSessionClient,
  type AuthDeps,
  type MockAuthScenario,
} from "@/lib/auth-client";

// Demo-only. The scenario switcher drives the mock auth responses so the whole
// flow can be built and recorded before real Supabase config is in place. Real
// integration = render <AccountPanel /> with no authDeps (it uses the real
// auth-client defaults).
const SCENARIOS: { id: MockAuthScenario; label: string }[] = [
  { id: "active", label: "Success (signed in)" },
  { id: "pending", label: "Confirmation required" },
  { id: "invalid", label: "Invalid credentials" },
  { id: "rateLimited", label: "Too many attempts" },
];

export default function AccountPage() {
  const [scenario, setScenario] = useState<MockAuthScenario>("active");

  // One mock session client per scenario so a sign-in persists for the sign-out
  // step within the demo.
  const authDeps: AuthDeps = useMemo(
    () => ({ fetchImpl: makeMockAuthFetch(scenario), client: makeMockSessionClient() }),
    [scenario]
  );

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks />
        <p>Demo auth: these screens use mock responses and do not reach real Supabase.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as MockAuthScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount (fresh mock session) when the scenario changes. */}
      <AccountPanel key={scenario} authDeps={authDeps} />
    </div>
  );
}