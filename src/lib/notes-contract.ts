// Contract for topic reference notes (EXQ-13), aligned to the EXQ-22 schema
// (public.reference_notes) and shared with the submission flow (EXQ-14).

// The database caps notes content at 50,000 characters (reference_notes.content).
export const MAX_NOTES_LENGTH = 50000;

// Notes as stored on a topic. One row per topic; a topic with no row is empty.
export type TopicNotes = {
  topicId: string;
  content: string;
};

// When an explanation is submitted (EXQ-14), the current notes content is copied
// into attempts.reference_notes_snapshot at insert time. The EXQ-22 trigger then
// rejects any UPDATE that changes that column, so an old attempt's notes can
// never be rewritten by later edits. This is that frozen copy.
export type NotesSnapshot = {
  topicId: string;
  content: string;
};

export type LoadResult =
  | { ok: true; notes: TopicNotes }
  | { ok: false; error: string };

export type SaveResult =
  | { ok: true; notes: TopicNotes }
  | { ok: false; error: string };

// EXQ-14 calls this to get the value it writes into reference_notes_snapshot.
export function takeNotesSnapshot(notes: TopicNotes): NotesSnapshot {
  return { topicId: notes.topicId, content: notes.content };
}