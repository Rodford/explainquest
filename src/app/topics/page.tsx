"use client";

import { useState } from "react";
import { mockSubjects, mockTopics } from "@/lib/mock-data";
import TopicCard from "@/components/topics/TopicCard";
import NewTopicModal from "@/components/topics/NewTopicModal";

import ScreenLinks from "@/components/ScreenLinks";

export default function TopicsPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="container topics-page">
      <ScreenLinks />
      <div className="topics-header">
        <h1>My Subjects</h1>
        <button type="button" className="btn-primary" onClick={() => setModalOpen(true)}>
          New topic
        </button>
      </div>

      {mockSubjects.map((subject) => {
        const topics = mockTopics.filter((t) => t.subjectId === subject.id);
        return (
          <section key={subject.id} className="topics-subject">
            <h2>{subject.name}</h2>
            {/* Responsive grid: 1 column on mobile, 2 on tablet, 3 on desktop. */}
            <div className="topics-grid">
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