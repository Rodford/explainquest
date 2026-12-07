// MOCK persistence for topic reference notes (EXQ-13), shaped to the real EXQ-22
// schema (public.reference_notes). Live reads/writes need the real Supabase env
// values and a signed-in user, so this stands in for now. When those are ready,
// replace the bodies of getNotes/saveNotes with the real calls sketched below;
// the signatures, contract types, editor, and tests stay exactly as they are.
//
// REAL getNotes(topicId):
//   const { data } = await supabase
//     .from("reference_notes").select("content").eq("topic_id", topicId).maybeSingle();
//   // RLS scopes rows to the signed-in user; a topic with no row -> empty notes.
//   return { ok: true, notes: { topicId, content: data?.content ?? "" } };
//
// REAL saveNotes(topicId, content):
//   const { error } = await supabase.from("reference_notes")
//     .upsert({ user_id: userId, topic_id: topicId, content }, { onConflict: "topic_id" });
//   return error
//     ? { ok: false, error: "Could not save notes. Please try again." }
//     : { ok: true, notes: { topicId, content } };

import { mockTopics } from "./mock-data";
import { MAX_NOTES_LENGTH } from "./notes-contract";
import type { LoadResult, SaveResult } from "./notes-contract";

// Pretend signed-in user. The real version reads it from the Supabase session.
const CURRENT_USER = "user-1";

type StoredTopic = { ownerId: string; content: string };

// An owned topic with notes, an owned topic with none, and one owned by someone
// else to exercise the ownership rejection RLS will enforce for real.
const seed: Record<string, StoredTopic> = {
  ...Object.fromEntries(mockTopics.map(t => [t.id, { ownerId: "user-1", content: t.referenceNotes }])),
  t1: { ownerId: "user-1", content: "# Loops\n\nA loop runs a block of code more than once." },
  t2: { ownerId: "user-1", content: "" },
  t9: { ownerId: "user-2", content: "Another student's private notes" },
};

const STORAGE_KEY = "exq13-notes";
let state: Record<string, StoredTopic> | null = null;

function getState(): Record<string, StoredTopic> {
  if (state) return state;
  if (typeof window !== "undefined") {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        state = { ...structuredClone(seed), ...JSON.parse(raw) } as Record<string, StoredTopic>;
        return state;
      } catch {
        // fall through to seed
      }
    }
  }
  state = structuredClone(seed);
  return state;
}

function persist() {
  if (typeof window !== "undefined" && state) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

let failNextSave = false;
export function __setFailNextSave(value: boolean) {
  failNextSave = value;
}

export function __reset() {
  state = null;
  failNextSave = false;
  if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getNotes(topicId: string): Promise<LoadResult> {
  await delay(150);
  const topics = getState();
  const topic = topics[topicId];
  if (!topic) return { ok: false, error: "Topic not found." };
  if (topic.ownerId !== CURRENT_USER) {
    return { ok: false, error: "You do not have access to this topic." };
  }
  return { ok: true, notes: { topicId, content: topic.content } };
}

export async function saveNotes(topicId: string, content: string): Promise<SaveResult> {
  await delay(300);
  if (failNextSave) {
    return { ok: false, error: "Could not save notes. Please try again." };
  }
  if (content.length > MAX_NOTES_LENGTH) {
    return { ok: false, error: `Notes can't exceed ${MAX_NOTES_LENGTH} characters.` };
  }
  const topics = getState();
  const topic = topics[topicId];
  if (!topic) return { ok: false, error: "Topic not found." };
  if (topic.ownerId !== CURRENT_USER) {
    return { ok: false, error: "You do not have access to this topic." };
  }
  topic.content = content;
  persist();
  return { ok: true, notes: { topicId, content } };
}