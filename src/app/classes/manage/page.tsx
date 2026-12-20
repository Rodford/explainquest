"use client";

import { useMemo } from "react";
import InstructorClassWorkspace from "@/components/classroom/InstructorClassWorkspace";
import ScreenLinks from "@/components/ScreenLinks";
import { realClassroomClient } from "@/lib/classroom-client";
import { studyFetch } from "@/lib/auth-client";

// EXQ-125: live instructor editor. Renders the EXQ-123 workspace against the real
// EXQ-124 routes (studyFetch attaches the session bearer token), so saved material
// persists and survives a refresh. Mirrors the /account -> /account/live pattern.
//
// canManage is true here because this is the instructor surface. Students use the
// read-only reader (EXQ-126); server-side ownership checks (classes.server.ts)
// are the hard guard. A client-side instructor-status signal would let us gate
// nav/controls by role too -- flagged to Rodney (see docs/EXQ-125-...).
export default function ManageClassesPage() {
  const client = useMemo(() => realClassroomClient(studyFetch), []);

  return (
    <div className="classroom-page">
      <ScreenLinks />
      <InstructorClassWorkspace client={client} canManage />
    </div>
  );
}