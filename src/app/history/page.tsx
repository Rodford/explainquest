"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ScreenLinks from "@/components/ScreenLinks";
import { mockTopics } from "@/lib/mock-data";
import AttemptHistory from "@/components/history/AttemptHistory";
import { makeMockHistory, type HistoryScenario } from "@/lib/history-client";
import { makeMockRetry } from "@/lib/retry-client";
import { makeMockRevision } from "@/lib/revision-client";

// Demo-only. The scenario switcher drives mock reads so the UI can be built and
// recorded before real auth is wired. Real integration = remove the loader/action
// props and pass a real topic id; the component falls back to the real /api endpoints.
const SCENARIOS: { id: HistoryScenario; label: string }[] = [
  { id: "twoAttempts", label: "Topic with two attempts" },
  { id: "empty", label: "Empty topic (no attempts)" },
  { id: "readFailure", label: "History read failure" },
];

function HistoryPageContent() {
  const params = useSearchParams();
  const requestedTopic = params.get("topic") ?? "t1";
  const [scenario, setScenario] = useState<HistoryScenario>("twoAttempts");
  const topic = mockTopics.find(t => t.id === requestedTopic);
  const mock = makeMockHistory(requestedTopic === "t1" ? scenario : "empty");
  if (!topic) return <div className="container"><ScreenLinks /><p>Topic not found. Choose a topic from Topics.</p></div>;

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId={topic.id} />
        <p>Sample history only. Loops has example attempts; other topics have none. Demo submissions are not added here.</p>
        <label>
          Demo scenario:
          <select disabled={topic.id !== "t1"} value={scenario} onChange={(e) => setScenario(e.target.value as HistoryScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AttemptHistory
        key={`${scenario}:${topic.id}`}
        topicId={topic.id}
        topicTitle={topic.title}
        loadHistory={mock.loadHistory}
        loadAttempt={mock.loadAttempt}
        retry={makeMockRetry("success")}
        submitRevision={makeMockRevision("success")}
      />
    </div>
  );
}
export default function HistoryPage() {
  return <Suspense fallback={<p>Loading screen...</p>}><HistoryPageContent /></Suspense>;
}