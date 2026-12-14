export type QuestDay = {
  date: string;
  timezone: string;
  quests: { id: string; topicId: string; title: string; status: "open" | "completed" }[];
  xp: number;
  level: number;
  levelSize: number;
  referenceNotes?: string;
};
