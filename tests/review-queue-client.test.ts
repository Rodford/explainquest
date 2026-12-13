import { describe, it, expect, vi } from "vitest";
import { fetchReviewQueue, queueReason } from "../src/lib/review-queue-client";
import type { ReviewQueueItem } from "../src/lib/review-queue";

function fetchReturning(body: unknown, status: number) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  );
}

function item(overrides: Partial<ReviewQueueItem>): ReviewQueueItem {
  return {
    topic_id: "t1",
    user_id: "u1",
    subject_id: "s1",
    topic_title: "Loops",
    topic_created_at: "2026-12-01T00:00:00Z",
    latest_attempt_id: "a1",
    last_attempt_at: "2026-12-05T00:00:00Z",
    evaluated_attempt_id: "a1",
    latest_score: 80,
    needs_more_context: false,
    last_activity_at: "2026-12-05T00:00:00Z",
    has_low_score: false,
    is_stale: false,
    ...overrides,
  };
}

describe("fetchReviewQueue", () => {
  it("returns the caller's queue items on success", async () => {
    const rows = [item({ topic_id: "t1", has_low_score: true, latest_score: 61 })];
    const result = await fetchReviewQueue(fetchReturning(rows, 200));
    expect(result).toEqual({ ok: true, items: rows });
  });

  it("attaches the Bearer token to the request", async () => {
    const fetchImpl = fetchReturning([], 200);
    await fetchReviewQueue(fetchImpl, "tok-abc");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/review-queue");
    expect(((init?.headers ?? {}) as Record<string, string>).Authorization).toBe("Bearer tok-abc");
  });

  it("treats a null body as an empty queue", async () => {
    const result = await fetchReviewQueue(fetchReturning(null, 200));
    expect(result).toEqual({ ok: true, items: [] });
  });

  it("maps 401 to unauthorized", async () => {
    const result = await fetchReviewQueue(fetchReturning({ error: "Sign in required." }, 401));
    expect(result).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("maps a 500 to unknown without leaking server detail", async () => {
    const result = await fetchReviewQueue(fetchReturning({ error: "private database detail" }, 500));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.kind).toBe("unknown");
    expect(result.message).not.toContain("private database detail");
  });

  it("maps a network failure to network", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    const result = await fetchReviewQueue(fetchImpl);
    expect(result).toMatchObject({ ok: false, kind: "network" });
  });
});

describe("queueReason", () => {
  it("flags a null or unscored result as needing more context", () => {
    expect(queueReason(item({ latest_score: null }))).toMatch(/context/i);
    expect(queueReason(item({ needs_more_context: true }))).toMatch(/context/i);
  });

  it("flags a low score and includes the score", () => {
    expect(queueReason(item({ has_low_score: true, latest_score: 62 }))).toMatch(/62/);
  });

  it("flags a stale topic", () => {
    expect(queueReason(item({ is_stale: true }))).toMatch(/recently/i);
  });
});