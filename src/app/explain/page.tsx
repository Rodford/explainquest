"use client";

import { useState } from "react";
import ExplanationWorkspace from "@/components/explain/ExplanationWorkspace";
import { makeMockSubmit, type MockScenario } from "@/lib/submit-client";
import { mockTopics } from "@/lib/mock-data";

// Demo-only. The scenario switcher drives the mock responses so the whole UI
// can be built and recorded before real auth and the AI evaluator are wired.
// Real integration = remove the `submit` prop and pass a real topic id.
const SCENARIOS: { id: MockScenario; label: string }[] = [
  { id: "success", label: "Success (coverage signal)" },
  { id: "needsMoreContext", label: "Needs more context (no score)" },
  { id: "evalUnavailable", label: "Evaluation failure" },
  { id: "duplicate", label: "Duplicate submission" },
  { id: "unauthorized", label: "Not signed in" },
];

export default function ExplainPage() {
  const topic = mockTopics.find((t) => t.referenceNotes) ?? mockTopics[0];
  const [scenario, setScenario] = useState<MockScenario>("success");

  return (
    <div>
      <div className="mx-auto max-w-2xl px-6 pt-6">
        <label className="text-sm font-medium text-[#252B45]">
          Demo scenario:{" "}
          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value as MockScenario)}
            className="ml-1 rounded border border-gray-300 p-1 text-sm"
          >
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount when the scenario changes. */}
      <ExplanationWorkspace
        key={scenario}
        topicId={topic.id}
        topicTitle={topic.title}
        referenceNotes={topic.referenceNotes}
        submit={makeMockSubmit(scenario)}
      />
    </div>
  );
}