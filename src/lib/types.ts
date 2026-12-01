// Shared shapes for the topics feature. When the real data layer is wired up,
// these should line up with the Supabase columns so swapping mock data for real
// rows is a small change.

export type Subject = {
  id: string;
  name: string;
};

export type Topic = {
  id: string;
  subjectId: string;
  title: string;
  referenceNotes: string;
  hasActiveQuest: boolean;
};