import { describe, it, expect, beforeEach } from "vitest";
import { getNotes, saveNotes, __setFailNextSave, __reset } from "../src/lib/notes-store";
import { takeNotesSnapshot, MAX_NOTES_LENGTH } from "../src/lib/notes-contract";

beforeEach(() => {
  __reset();
});

describe("topic reference notes (EXQ-13)", () => {
  it("saves notes for a topic the user owns", async () => {
    const result = await saveNotes("t1", "# Updated\n\nNew notes.");
    expect(result.ok).toBe(true);
    const reload = await getNotes("t1");
    expect(reload.ok).toBe(true);
    if (reload.ok) expect(reload.notes.content).toBe("# Updated\n\nNew notes.");
  });

  it("allows saving empty notes (a topic may have none)", async () => {
    const result = await saveNotes("t1", "");
    expect(result.ok).toBe(true);
    const reload = await getNotes("t1");
    if (reload.ok) expect(reload.notes.content).toBe("");
  });

  it("rejects notes over the 50,000 character limit", async () => {
    const result = await saveNotes("t1", "x".repeat(MAX_NOTES_LENGTH + 1));
    expect(result.ok).toBe(false);
  });

  it("surfaces a readable error when the save fails", async () => {
    __setFailNextSave(true);
    const result = await saveNotes("t1", "will not save");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/could not save/i);
  });

  it("rejects saving to a topic the user does not own", async () => {
    const result = await saveNotes("t9", "sneaky edit");
    expect(result.ok).toBe(false);
  });

  it("rejects reading a topic the user does not own", async () => {
    const result = await getNotes("t9");
    expect(result.ok).toBe(false);
  });

  it("keeps a notes snapshot immutable when notes are edited later", async () => {
    const loaded = await getNotes("t1");
    if (!loaded.ok) throw new Error("expected notes");
    const snapshot = takeNotesSnapshot(loaded.notes);
    await saveNotes("t1", "completely different notes");
    expect(snapshot.content).toBe(loaded.notes.content);
  });
});