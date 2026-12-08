"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ScreenLinks from "@/components/ScreenLinks";
import { mockTopics } from "@/lib/mock-data";
import TopicNotesEditor from "@/components/notes/TopicNotesEditor";
import { __setFailNextSave } from "@/lib/notes-store";

// Demo page for EXQ-13. The switcher shows the states the editor handles: owned
// with notes, owned but empty, and not owned (load rejects). The failure
// checkbox is a demo aid for the save-error path.
const TOPICS = [...mockTopics.map(t => ({ id: t.id, label: t.title })),
  { id: "t9", label: "Someone else's topic (not owned)" }];

function NotesPageContent() {
  const params = useSearchParams();
  const requestedTopic = params.get("topic") ?? "t1";
  const router = useRouter();
  const topicId = requestedTopic;
  if (!TOPICS.some(t => t.id === topicId)) return <div className="container"><ScreenLinks /><p>Topic not found. Choose a topic from Topics.</p></div>;

  return (
    <div>
      <div className="explain-demo-bar">
        <ScreenLinks topicId={topicId} />
        <label>
          Topic:
          <select value={topicId} onChange={(e) => router.push(`/notes?topic=${encodeURIComponent(e.target.value)}`)}>
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          <input type="checkbox" onChange={(e) => __setFailNextSave(e.target.checked)} /> Simulate
          save failing (demo)
        </label>
      </div>

      <TopicNotesEditor key={topicId} topicId={topicId} />
    </div>
  );
}
export default function NotesPage() {
  return <Suspense fallback={<p>Loading screen...</p>}><NotesPageContent /></Suspense>;
}
