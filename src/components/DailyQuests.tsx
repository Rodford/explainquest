"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { studyFetch } from "@/lib/auth-client";
import { submitExplanationRequest } from "@/lib/submit-client";
import type { QuestDay } from "@/lib/quests";
import ExplanationWorkspace from "./explain/ExplanationWorkspace";
import QuestProgress from "./QuestProgress";

type Practice = { quest: string; topicId: string };

export default function DailyQuests({ practice }: { practice?: Practice }) {
  const [day, setDay] = useState<QuestDay>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const questId = practice?.quest;
  const topicId = practice?.topicId;

  useEffect(() => {
    // This POST can already have created the daily batch by the time we leave.
    // Ignore stale results, including during Strict Mode's setup/cleanup cycle.
    let active = true;
    async function load() {
      setError("");
      try {
        const path = questId === undefined ? "/api/quests" : "/api/quests?quest=" + encodeURIComponent(questId);
        const response = await studyFetch(path, { method: "POST" });
        if (!active) return;
        if (response.status === 401) {
          setDay(undefined);
          setError("Sign in to see your daily quests.");
          return;
        }
        if (response.status === 404) {
          setDay(undefined);
          setError("This quest is unavailable today.");
          return;
        }
        if (!response.ok) throw new Error();
        const result: QuestDay = await response.json();
        if (!active) return;
        if (questId !== undefined && !result.quests.some(q => q.id === questId && q.topicId === topicId)) {
          setDay(undefined);
          setError("This quest does not match the selected topic.");
          return;
        }
        setDay(result);
      } catch {
        if (active) setError("Could not refresh daily quests.");
      }
    }
    void load();
    return () => { active = false; };
  }, [questId, topicId, reload]);

  const selected = day?.quests.find(q => q.id === questId);
  const completed = selected?.status === "completed";
  return <>
    <section className={practice ? "container panel" : "panel"} aria-label="Daily quests">
      <h2>Daily quests</h2>
      {!day && !error && <p role="status">Loading quests…</p>}
      {error && <p role="alert">{error}{" "}
        <button type="button" className="btn-secondary" onClick={() => setReload(n => n + 1)}>Try again</button>
      </p>}
      {day && <>
        <p aria-live="polite">Level {day.level} · {day.xp} XP</p>
        <QuestProgress key={day.date} xp={day.xp} levelSize={day.levelSize} />
        <p className="muted">{day.date} · {day.timezone} · Score 70 or higher to earn 50 XP per quest.</p>
        {!day.quests.length && <p>No quests yet. Add a topic to get started.</p>}
        <ul>
          {day.quests.map(q => <li key={q.id}>
            {q.status === "completed" ? <>{q.title} · Completed</> :
              q.id === questId ? q.title :
              <Link href={`/explain?topic=${q.topicId}&quest=${q.id}`}>{q.title}</Link>}
            {" · "}<Link href={`/history?topic=${q.topicId}`}>History</Link>
          </li>)}
        </ul>
      </>}
      <Link href="/account/live">Student account</Link>
    </section>
    {selected && <ExplanationWorkspace
      topicId={selected.topicId}
      topicTitle={selected.title}
      referenceNotes={day?.referenceNotes ?? ""}
      completed={completed}
      submit={async body => {
        const result = await submitExplanationRequest({ ...body, questId: selected.id }, studyFetch);
        if (result.ok) setReload(n => n + 1);
        return result;
      }}
    />}
  </>;
}
