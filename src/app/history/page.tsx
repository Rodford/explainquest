"use client";

import { useState } from "react";
import AttemptHistory from "@/components/history/AttemptHistory";
import { makeMockHistory, type HistoryScenario } from "@/lib/history-client";

// Demo-only. The scenario switcher drives mock reads so the UI can be built and
// recorded before real auth is wired. Real integration = remove the loader props
// and pass a real topic id; the component falls back to the real /api endpoints.
const SCENARIOS: { id: HistoryScenario; label: string }[] = [
  { id: "twoAttempts", label: "Topic with two attempts" },
  { id: "empty", label: "Empty topic (no attempts)" },
  { id: "readFailure", label: "History read failure" },
];

export default function HistoryPage() {
  const [scenario, setScenario] = useState<HistoryScenario>("twoAttempts");
  const mock = makeMockHistory(scenario);

  return (
    <div>
      <div className="explain-demo-bar">
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as HistoryScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AttemptHistory
        key={scenario}
        topicId="t1"
        topicTitle="Loops"
        loadHistory={mock.loadHistory}
        loadAttempt={mock.loadAttempt}
      />
    </div>
  );
}