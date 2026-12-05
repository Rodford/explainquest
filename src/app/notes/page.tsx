"use client";

import { useState } from "react";
import TopicNotesEditor from "@/components/notes/TopicNotesEditor";
import { __setFailNextSave } from "@/lib/notes-store";

// Demo page for EXQ-13. The switcher shows the states the editor handles: owned
// with notes, owned but empty, and not owned (load rejects). The failure
// checkbox is a demo aid for the save-error path.
const TOPICS = [
  { id: "t1", label: "Loops (owned, has notes)" },
  { id: "t2", label: "Functions (owned, empty)" },
  { id: "t9", label: "Someone else's topic (not owned)" },
];

export default function NotesPage() {
  const [topicId, setTopicId] = useState("t1");

  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm font-medium">
          Topic:{" "}
          <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-500">
          <input type="checkbox" onChange={(e) => __setFailNextSave(e.target.checked)} />{" "}
          Simulate save failing (demo)
        </label>
      </div>

      <TopicNotesEditor key={topicId} topicId={topicId} />
    </div>
  );
}