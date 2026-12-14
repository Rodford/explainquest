"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import DailyQuests from "@/components/DailyQuests";
import ScreenLinks from "@/components/ScreenLinks";
import { getNotes } from "@/lib/notes-store";
import ExplanationWorkspace from "@/components/explain/ExplanationWorkspace";
import { makeMockSubmit, type MockScenario } from "@/lib/submit-client";
import { mockTopics } from "@/lib/mock-data";

// The scenario switcher only applies to sample topics. Quest links use saved notes and authenticated submissions.
const SCENARIOS: { id: MockScenario; label: string }[] = [
  { id: "success", label: "Success (coverage signal)" },
  { id: "needsMoreContext", label: "Needs more context (no score)" },
  { id: "evalUnavailable", label: "Evaluation failure" },
  { id: "duplicate", label: "Duplicate submission" },
  { id: "unauthorized", label: "Not signed in" },
];

function ExplainPageContent() {
  const params = useSearchParams();
  const quest = params.get("quest");
  if (quest !== null) {
    const topicId = params.get("topic") ?? "";
    return <>
      <div className="container"><ScreenLinks topicId={topicId} /></div>
      <DailyQuests key={quest + topicId} practice={{ quest, topicId }} />
    </>;
  }
  return <DemoExplain />;
}

function DemoExplain() {
  const params = useSearchParams();
  const requestedTopic = params.get("topic") ?? "t1";
  const topic = mockTopics.find(t => t.id === requestedTopic);
  const [notes, setNotes] = useState<{ id: string; text?: string; error?: string } | null>(null);
  useEffect(() => {
    let active = true;
    getNotes(requestedTopic).then(result => {
      if (active) setNotes(result.ok ? { id: requestedTopic, text: result.notes.content } : { id: requestedTopic, error: result.error });
    });
    return () => { active = false; };
  }, [requestedTopic]);
  const [scenario, setScenario] = useState<MockScenario>("success");

  if (!topic) return <div className="container"><ScreenLinks /><p>Topic not found. Choose a topic from Topics.</p></div>;
  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId={topic.id} />
        <p>Demo feedback: submissions here are not saved to history and do not call AI.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as MockScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount when the scenario changes. */}
      {notes?.id !== topic.id ? <p>Loading saved notes...</p> : notes.error ? <p role="alert">{notes.error}</p> : <ExplanationWorkspace
        key={`${scenario}:${topic.id}`}
        topicId={topic.id}
        topicTitle={topic.title}
        referenceNotes={notes.text ?? ""}
        submit={makeMockSubmit(scenario)}
      />}
    </div>
  );
}
export default function ExplainPage() {
  return <Suspense fallback={<p>Loading screen...</p>}><ExplainPageContent /></Suspense>;
}
