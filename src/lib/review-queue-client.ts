// Client-side wiring for the review queue (EXQ-110). Reads GET /api/review-queue
// (which runs the existing get_review_queue query) and normalizes the response.
// Eligibility (low score, stale, null score) is computed server-side and arrives
// as flags on each row; queueReason only turns those flags into a display label.

import type { ReviewQueueItem } from "@/lib/review-queue";

export type ReviewQueueResult =
  | { ok: true; items: ReviewQueueItem[] }
  | { ok: false; kind: "unauthorized" | "network" | "unknown"; message: string };

export async function fetchReviewQueue(
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<ReviewQueueResult> {
  let response: Response;
  try {
    response = await fetchImpl("/api/review-queue", {
      method: "GET",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }

  let data: { error?: string } | ReviewQueueItem[] | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      const msg = !Array.isArray(data) && typeof data?.error === "string" ? data.error : null;
      return { ok: false, kind: "unauthorized", message: msg ?? "Sign in to see your review queue." };
    }
    // Never echo server detail for other failures.
    return { ok: false, kind: "unknown", message: "Couldn't load your review queue. Try again." };
  }

  const items = Array.isArray(data) ? data : [];
  return { ok: true, items };
}

// Human-readable reason a topic is in the queue, from the server-computed flags.
export function queueReason(item: ReviewQueueItem): string {
  if (item.latest_score === null || item.needs_more_context) return "Needs more context (not yet scored)";
  if (item.has_low_score) return `Low score (${item.latest_score})`;
  if (item.is_stale) return "Not practiced recently";
  return "Due for review";
}

// Canned data for building/demoing the UI before real auth is wired.
export type ReviewQueueScenario = "items" | "empty" | "loadFailure";

export function makeMockReviewQueue(
  scenario: ReviewQueueScenario,
  delayMs = 500
): () => Promise<ReviewQueueResult> {
  const base = (overrides: Partial<ReviewQueueItem>): ReviewQueueItem => ({
    topic_id: "t1",
    user_id: "u1",
    subject_id: "s1",
    topic_title: "Loops",
    topic_created_at: "2026-12-01T00:00:00Z",
    latest_attempt_id: "a1",
    last_attempt_at: "2026-12-07T00:00:00Z",
    evaluated_attempt_id: "a1",
    latest_score: 80,
    needs_more_context: false,
    last_activity_at: "2026-12-07T00:00:00Z",
    has_low_score: false,
    is_stale: false,
    ...overrides,
  });

  const items: ReviewQueueItem[] = [
    base({ topic_id: "t1", topic_title: "Loops", has_low_score: true, latest_score: 61 }),
    base({ topic_id: "t2", topic_title: "Recursion", is_stale: true, latest_score: 88, last_activity_at: "2026-12-01T00:00:00Z" }),
    base({ topic_id: "t3", topic_title: "Big-O notation", latest_score: null, needs_more_context: true, evaluated_attempt_id: null }),
  ];

  return async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (scenario === "loadFailure") return { ok: false, kind: "unknown", message: "Couldn't load your review queue. Try again." };
    if (scenario === "empty") return { ok: true, items: [] };
    return { ok: true, items };
  };
}