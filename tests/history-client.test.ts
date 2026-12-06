import { describe, it, expect, vi } from "vitest";
import { fetchAttemptDetail, fetchAttemptHistory } from "../src/lib/history-client";

function jsonFetch(status: number, payload: unknown) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      })
  ) as unknown as typeof fetch;
}

describe("fetchAttemptHistory", () => {
  it("maps rows to camelCase items and preserves order", async () => {
    const f = jsonFetch(200, {
      items: [
        { id: "a2", topic_id: "t1", topic_title_snapshot: "Loops", difficulty: "intermediate", prior_attempt_id: null, status: "completed", created_at: "2026-12-05T15:30:00Z" },
        { id: "a1", topic_id: "t1", topic_title_snapshot: "Loops", difficulty: "beginner", prior_attempt_id: null, status: "processing", created_at: "2026-12-04T09:15:00Z" },
      ],
      nextOffset: null,
    });
    const res = await fetchAttemptHistory("t1", f);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.items[0]).toEqual({ id: "a2", topicId: "t1", topicTitle: "Loops", difficulty: "intermediate", status: "completed", createdAt: "2026-12-05T15:30:00Z" });
    expect(res.items.map((i) => i.status)).toEqual(["completed", "processing"]);
    expect(f).toHaveBeenCalledWith("/api/attempts/history?topicId=t1", expect.objectContaining({ method: "GET" }));
  });

  it("handles an empty topic", async () => {
    const res = await fetchAttemptHistory("t1", jsonFetch(200, { items: [], nextOffset: null }));
    expect(res).toEqual({ ok: true, items: [], nextOffset: null });
  });

  it("maps 401 to unauthorized", async () => {
    const res = await fetchAttemptHistory("t1", jsonFetch(401, { error: "Sign in to continue." }));
    expect(res).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("maps a thrown fetch to a network error", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const res = await fetchAttemptHistory("t1", failing);
    expect(res).toMatchObject({ ok: false, kind: "network" });
  });
});

describe("fetchAttemptDetail", () => {
  const raw = {
    id: "a1",
    topic_id: "t1",
    explanation_text: "A while loop checks its condition.",
    difficulty: "beginner",
    prior_attempt_id: null,
    topic_title_snapshot: "Loops",
    status: "completed",
    created_at: "2026-12-04T09:15:00Z",
    updated_at: "2026-12-04T09:16:00Z",
    evaluation: {
      id: "e1",
      strengths: ["Clear."],
      gaps: ["Missing infinite loop."],
      feedback_text: "Good summary.",
      follow_up_question: "What stops it?",
      match_score: 82,
      needs_more_context: false,
      criterion_results: null,
      rubric_version: 1,
      created_at: "2026-12-04T09:16:00Z",
    },
  };

  it("maps the attempt and snake_case evaluation to the Evaluation shape", async () => {
    const res = await fetchAttemptDetail("a1", jsonFetch(200, raw));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.attempt.explanation).toBe("A while loop checks its condition.");
    expect(res.attempt.evaluation).toEqual({
      strengths: ["Clear."],
      gaps: ["Missing infinite loop."],
      summary: "Good summary.",
      followUpQuestion: "What stops it?",
      matchScore: 82,
      needsMoreContext: false,
    });
  });

  it("returns a null evaluation when the attempt has none", async () => {
    const res = await fetchAttemptDetail("a1", jsonFetch(200, { ...raw, evaluation: null }));
    expect(res.ok && res.attempt.evaluation).toBeNull();
  });

  it("preserves a null score when context was insufficient", async () => {
    const res = await fetchAttemptDetail("a1", jsonFetch(200, {
      ...raw,
      evaluation: { ...raw.evaluation, match_score: null, needs_more_context: true },
    }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.attempt.evaluation?.matchScore).toBeNull();
    expect(res.attempt.evaluation?.needsMoreContext).toBe(true);
  });

  it("maps 404 to notFound", async () => {
    const res = await fetchAttemptDetail("missing", jsonFetch(404, { error: "Attempt not found." }));
    expect(res).toMatchObject({ ok: false, kind: "notFound" });
  });

  it("requests the attempt by id", async () => {
    const f = jsonFetch(200, raw);
    await fetchAttemptDetail("a1", f);
    expect(f).toHaveBeenCalledWith("/api/attempts/a1", expect.objectContaining({ method: "GET" }));
  });
});