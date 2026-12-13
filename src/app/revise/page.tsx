"use client";

import { useState } from "react";
import ScreenLinks from "@/components/ScreenLinks";
import RevisionEditor from "@/components/explain/RevisionEditor";
import { makeMockRevision, type MockRevisionScenario } from "@/lib/revision-client";
import type { Evaluation } from "@/lib/validation";

// Demo-only. The scenario switcher drives mock revision responses so the flow can
// be built and recorded before real auth + AI are wired. Real integration =
// render <RevisionEditor .../> with no submitRevision prop (it calls the real
// revision route) plus getAccessToken, sourcing the original from fetchAttemptDetail.
const SCENARIOS: { id: MockRevisionScenario; label: string }[] = [
  { id: "success", label: "Revision succeeds (new evaluation)" },
  { id: "notFound", label: "Original not found" },
  { id: "rateLimited", label: "Rate limited" },
  { id: "evalUnavailable", label: "Evaluation unavailable" },
];

const PRIOR_EVALUATION: Evaluation = {
  strengths: ["Explains that the condition is checked before each pass."],
  gaps: ["Doesn't mention what happens when the condition starts false.", "No mention of the infinite-loop risk."],
  summary: "A good first explanation with a couple of gaps to close.",
  followUpQuestion: "What happens if the condition is false from the start?",
  matchScore: 74,
  needsMoreContext: false,
};

const ORIGINAL_EXPLANATION =
  "A while loop runs its body while the condition is true, checking the condition before each pass.";

export default function RevisePage() {
  const [scenario, setScenario] = useState<MockRevisionScenario>("success");

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId="t1" />
        <p>Demo revision: submissions here use mock responses and do not call AI.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as MockRevisionScenario)}>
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
        <RevisionEditor
          key={scenario}
          originalAttemptId="11111111-1111-4111-8111-111111111111"
          topicTitle="Loops"
          originalExplanation={ORIGINAL_EXPLANATION}
          originalDifficulty="beginner"
          priorEvaluation={PRIOR_EVALUATION}
          submitRevision={makeMockRevision(scenario)}
        />
      </div>
    </div>
  );
}