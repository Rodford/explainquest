"use client";

import ScreenLinks from "@/components/ScreenLinks";
import type { Topic } from "@/lib/types";

// A single topic tile.
export default function TopicCard({ topic }: { topic: Topic }) {
  return (
    <div className="topic-card">
      <div className="topic-card-head">
        <h3>{topic.title}</h3>
        {topic.hasActiveQuest && <span className="topic-quest-badge">Active quest</span>}
      </div>
      {topic.referenceNotes && <p className="topic-card-notes">{topic.referenceNotes}</p>}
      <ScreenLinks topicId={topic.id} />
    </div>
  );
}