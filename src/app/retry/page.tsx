"use client";

import { useState } from "react";
import ScreenLinks from "@/components/ScreenLinks";
import RetryPanel from "@/components/explain/RetryPanel";
import { makeMockRetry, type MockRetryScenario } from "@/lib/retry-client";

// Demo-only. The scenario switcher drives mock retry responses so the recovery
// flow can be built and recorded before real auth + AI are wired. Real
// integration = render <RetryPanel attemptId=... explanation=... /> with no retry
// prop (it calls the real retry route) plus getAccessToken.
const SCENARIOS: { id: MockRetryScenario; label: string }[] = [
  { id: "success", label: "Retry succeeds (new evaluation)" },
  { id: "rateLimited", label: "Rate limited (cooldown)" },
  { id: "evalUnavailable", label: "Evaluation still unavailable" },
  { id: "unauthorized", label: "Not signed in" },
];

const SAMPLE_EXPLANATION =
  "A while loop keeps running its body as long as its condition is true. It checks the condition before each pass, so if the condition is false to start with, the body never runs.";

export default function RetryPage() {
  const [scenario, setScenario] = useState<MockRetryScenario>("success");

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId="t1" />
        <p>Demo recovery: retries here use mock responses and do not call AI.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as MockRetryScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount when the scenario changes. */}
      <div className="container">
        <RetryPanel
          key={scenario}
          attemptId="11111111-1111-4111-8111-111111111111"
          explanation={SAMPLE_EXPLANATION}
          topicTitle="Loops"
          retry={makeMockRetry(scenario)}
        />
      </div>
    </div>
  );
}