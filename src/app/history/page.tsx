"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { studyFetch } from "@/lib/auth-client";
import { submitRevisionRequest } from "@/lib/revision-client";
import { retryEvaluationRequest } from "@/lib/retry-client";
import { uuid } from "@/lib/validation";
import ScreenLinks from "@/components/ScreenLinks";
import { mockTopics } from "@/lib/mock-data";
import AttemptHistory from "@/components/history/AttemptHistory";
import { fetchAttemptHistory, fetchAttemptDetail, makeMockHistory, type HistoryScenario } from "@/lib/history-client";
import { makeMockRetry } from "@/lib/retry-client";
import { makeMockRevision } from "@/lib/revision-client";

// UUID topics use authenticated study clients. Sample topics retain the demo controls.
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
  if (uuid.safeParse(requestedTopic).success) return <>
    <div className="container"><ScreenLinks topicId={requestedTopic} /></div>
    <AttemptHistory key={requestedTopic} topicId={requestedTopic} topicTitle="this topic"
      loadHistory={id => fetchAttemptHistory(id, studyFetch)}
      loadAttempt={id => fetchAttemptDetail(id, studyFetch)}
      retry={(id, key) => retryEvaluationRequest(id, key, studyFetch)}
      submitRevision={(id, body) => submitRevisionRequest(id, body, studyFetch)}
    />
  </>;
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