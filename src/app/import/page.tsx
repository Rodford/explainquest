"use client";

import { useState } from "react";
import ScreenLinks from "@/components/ScreenLinks";
import PdfImport from "@/components/notes/PdfImport";
import { makeMockExtract, type PdfScenario } from "@/lib/pdf-import-client";

// Demo-only. The scenario switcher drives mock extraction so the flow can be
// built and recorded before real auth is wired. Real integration = remove the
// extract prop and the component uploads to /api/materials/pdf.
const SCENARIOS: { id: PdfScenario; label: string }[] = [
  { id: "success", label: "Text-based PDF (success)" },
  { id: "noText", label: "Image-only PDF (no text)" },
  { id: "failed", label: "Damaged PDF (extraction fails)" },
];

export default function ImportPage() {
  const [scenario, setScenario] = useState<PdfScenario>("success");

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId="t1" />
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as PdfScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="container">
        <PdfImport key={scenario} topicId="t1" extract={makeMockExtract(scenario)} />
      </div>
    </div>
  );
}