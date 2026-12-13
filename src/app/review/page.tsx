"use client";

import { useState } from "react";
import ScreenLinks from "@/components/ScreenLinks";
import ReviewQueue from "@/components/review/ReviewQueue";
import { makeMockReviewQueue, type ReviewQueueScenario } from "@/lib/review-queue-client";

// Demo-only. The scenario switcher drives mock reads so the UI can be built and
// recorded before real auth is wired. Real integration = render <ReviewQueue />
// with no load prop (it reads the real /api/review-queue route).
const SCENARIOS: { id: ReviewQueueScenario; label: string }[] = [
  { id: "items", label: "Topics to review" },
  { id: "empty", label: "Nothing to review" },
  { id: "loadFailure", label: "Load failure" },
];

export default function ReviewPage() {
  const [scenario, setScenario] = useState<ReviewQueueScenario>("items");

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId="t1" />
        <p>Demo review queue: uses mock data and does not call the server.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as ReviewQueueScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount when the scenario changes. */}
      <ReviewQueue key={scenario} load={makeMockReviewQueue(scenario)} />
    </div>
  );
}