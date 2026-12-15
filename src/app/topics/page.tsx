"use client";

import { useMemo, useState } from "react";
import SubjectsManager from "@/components/topics/SubjectsManager";
import { makeMockMaterials, type MaterialsScenario } from "@/lib/materials-client";

// Demo-only. The scenario switcher drives a mock client so the flow can be built
// and recorded before real auth. Real integration = render
// <SubjectsManager client={realMaterialsClient(getAccessToken)} />.
const SCENARIOS: { id: MaterialsScenario; label: string }[] = [
  { id: "populated", label: "Subjects with topics" },
  { id: "empty", label: "No subjects yet" },
  { id: "loadFailure", label: "Load failure" },
];

export default function TopicsPage() {
  const [scenario, setScenario] = useState<MaterialsScenario>("populated");
  const client = useMemo(() => makeMockMaterials(scenario), [scenario]);

  return (
    <div>
      <div className="explain-demo-bar">
        <p>Demo subjects/topics: uses mock data and does not call the server.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as MaterialsScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount (fresh mock state) when the scenario changes. */}
      <SubjectsManager key={scenario} client={client} />
    </div>
  );
}