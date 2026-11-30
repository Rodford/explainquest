"use client";

import { useState } from "react";
import { mockSubjects, mockTopics } from "@/lib/mock-data";
import TopicCard from "@/components/topics/TopicCard";
import NewTopicModal from "@/components/topics/NewTopicModal";

export default function TopicsPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-[#252B45]">My Subjects</h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
        >
          New topic
        </button>
      </div>

      {mockSubjects.map((subject) => {
        const topics = mockTopics.filter((t) => t.subjectId === subject.id);
        return (
          <section key={subject.id} className="mt-6">
            <h2 className="text-lg font-semibold text-[#252B45]">{subject.name}</h2>
            {/* Responsive grid: 1 column on mobile, 2 on tablet, 3 on desktop. */}
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {topics.map((topic) => (
                <TopicCard key={topic.id} topic={topic} />
              ))}
            </div>
          </section>
        );
      })}

      <NewTopicModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}