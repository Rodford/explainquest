"use client";

import ExplanationWorkspace from "@/components/explain/ExplanationWorkspace";
import { mockTopics } from "@/lib/mock-data";

// Until the dashboard wires real navigation, just grab the first topic that
// has reference notes so the workspace has something to show.
export default function ExplainPage() {
  const topic = mockTopics.find((t) => t.referenceNotes) ?? mockTopics[0];

  return (
    <ExplanationWorkspace
      topicTitle={topic.title}
      referenceNotes={topic.referenceNotes}
    />
  );
}