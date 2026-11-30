// Counts words by splitting on whitespace and dropping empty chunks.
// The explanation workspace uses this to enforce the 20 to 1000 word range.
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  return trimmed.split(/\s+/).length;
}