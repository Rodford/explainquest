"use client";

import { useMemo } from "react";
import StudentClassReader from "@/components/classroom/StudentClassReader";
import ScreenLinks from "@/components/ScreenLinks";
import { realClassroomClient } from "@/lib/classroom-client";
import { studyFetch } from "@/lib/auth-client";

// EXQ-126: live student reader. Renders the read-only reader against the real
// EXQ-124 routes (studyFetch attaches the session bearer token). The student sees
// only enrolled classes (server-scoped), reads saved material, and cannot edit.
// Mirrors the /account -> /account/live and /classes/manage conventions.
export default function ReadClassesPage() {
  const client = useMemo(() => realClassroomClient(studyFetch), []);

  return (
    <div className="classroom-page">
      <ScreenLinks />
      <StudentClassReader client={client} />
    </div>
  );
}