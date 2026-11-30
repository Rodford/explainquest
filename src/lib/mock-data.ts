// Temporary stand-in for the database so the UI can be built and demoed before
// the real Supabase data layer is connected. Swap these for real rows later.

import type { Subject, Topic } from "./types";

export const mockSubjects: Subject[] = [
  { id: "s1", name: "Introduction to Programming" },
  { id: "s2", name: "Data Structures" },
];

export const mockTopics: Topic[] = [
  {
    id: "t1",
    subjectId: "s1",
    title: "Loops",
    referenceNotes: "A while loop checks its condition before running the body.",
    hasActiveQuest: true,
  },
  { id: "t2", subjectId: "s1", title: "Functions", referenceNotes: "", hasActiveQuest: false },
  { id: "t3", subjectId: "s1", title: "Conditionals", referenceNotes: "", hasActiveQuest: false },
  {
    id: "t4",
    subjectId: "s2",
    title: "Arrays",
    referenceNotes: "Fixed-size, index-based collection stored contiguously.",
    hasActiveQuest: true,
  },
  { id: "t5", subjectId: "s2", title: "Linked Lists", referenceNotes: "", hasActiveQuest: false },
];