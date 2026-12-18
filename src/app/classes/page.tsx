"use client";

import { useMemo, useState } from "react";
import InstructorClassWorkspace from "@/components/classroom/InstructorClassWorkspace";
import StudentClassReader from "@/components/classroom/StudentClassReader";
import ScreenLinks from "@/components/ScreenLinks";
import { makeMockClassroom, type ClassroomScenario } from "@/lib/classroom-client";

// Demo-only (EXQ-123). The scenario switcher drives a mock classroom client so
// the instructor and student journeys can be built and reviewed before the real
// class/material services (classes.server.ts) are wired in.
const SCENARIOS: { id: ClassroomScenario; label: string; view: "instructor" | "student" }[] = [
  { id: "instructor", label: "Instructor - classes & material", view: "instructor" },
  { id: "instructorEmpty", label: "Instructor - class with no material (empty)", view: "instructor" },
  { id: "instructorSaveFailure", label: "Instructor - save fails", view: "instructor" },
  { id: "instructorLoadFailure", label: "Instructor - load fails", view: "instructor" },
  { id: "instructorAccessDenied", label: "Instructor - access denied", view: "instructor" },
  { id: "student", label: "Student - read material", view: "student" },
  { id: "studentEmpty", label: "Student - enrolled, no material (empty)", view: "student" },
];

export default function ClassesPage() {
  const [scenario, setScenario] = useState<ClassroomScenario>("instructor");
  const current = SCENARIOS.find((s) => s.id === scenario) ?? SCENARIOS[0];
  const client = useMemo(() => makeMockClassroom(scenario), [scenario]);

  return (
    <div className="classroom-page">
      <ScreenLinks />
      <div className="explain-demo-bar">
        <p>Demo class journeys (EXQ-123): mock data only, nothing is saved to the server.</p>
        <label>
          Demo scenario:
          <select value={scenario} onChange={(e) => setScenario(e.target.value as ClassroomScenario)}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* key forces a clean remount (fresh mock state) when the scenario changes. */}
      {current.view === "instructor" ? (
        <InstructorClassWorkspace key={scenario} client={client} />
      ) : (
        <StudentClassReader key={scenario} client={client} />
      )}
    </div>
  );
}