"use client";

import type { Topic } from "@/lib/types";

// A single topic tile. Server component by default since it has no
// interactivity, which keeps the client bundle small.
export default function TopicCard({ topic }: { topic: Topic }) {
  return (
    <div className="rounded-lg border border-gray-200 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-[#252B45]">{topic.title}</h3>
        {topic.hasActiveQuest && (
          <span className="shrink-0 rounded-full bg-[#7040E8]/10 px-2 py-0.5 text-xs font-medium text-[#7040E8]">
            Active quest
          </span>
        )}
      </div>
      {topic.referenceNotes && (
        <p className="mt-2 line-clamp-2 text-sm text-gray-500">
          {topic.referenceNotes}
        </p>
      )}
    </div>
  );
}