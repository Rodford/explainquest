import { describe, it, expect, vi } from "vitest";
import {
  MAX_EXPLANATION_CHARS,
  checkExplanation,
  submitExplanationRequest,
  type SubmissionBody,
} from "../src/lib/submit-client";
import { explanationSchema } from "../src/lib/validation";
import { randomUUID } from "node:crypto";

const body = (): SubmissionBody => ({
  topicId: randomUUID(),
  requestKey: randomUUID(),
  explanation: "A while loop checks its condition before each pass.",
  difficulty: "beginner",
  priorAttemptId: null,
});

const evaluation = {
  strengths: ["ok"],
  gaps: [],
  summary: "ok",
  followUpQuestion: "q",
  matchScore: 80,
  needsMoreContext: false,
};

function jsonFetch(status: number, payload: unknown) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      })
  ) as unknown as typeof fetch;
}

describe("checkExplanation (browser validation mirrors the server)", () => {
  it("rejects empty and whitespace-only text", () => {
    expect(checkExplanation("").ok).toBe(false);
    expect(checkExplanation("   \n\t ").ok).toBe(false);
  });

  it("accepts text at the maximum and rejects maximum+1", () => {
    expect(checkExplanation("a".repeat(MAX_EXPLANATION_CHARS)).ok).toBe(true);
    expect(checkExplanation("a".repeat(MAX_EXPLANATION_CHARS + 1)).ok).toBe(false);
  });
});

describe("shared maximum matches the server schema", () => {
  const base = { topicId: randomUUID(), requestKey: randomUUID(), difficulty: "beginner" as const };

  it("explanationSchema accepts the maximum", () => {
    expect(explanationSchema.safeParse({ ...base, explanation: "a".repeat(MAX_EXPLANATION_CHARS) }).success).toBe(true);
  });

  it("explanationSchema rejects maximum+1", () => {
    expect(explanationSchema.safeParse({ ...base, explanation: "a".repeat(MAX_EXPLANATION_CHARS + 1) }).success).toBe(false);
  });
});

describe("submitExplanationRequest response mapping", () => {
  it("maps 201 to a new success", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(201, { attemptId: "a1", evaluation, cached: false }));
    expect(res).toEqual({ ok: true, attemptId: "a1", evaluation, cached: false });
  });

  it("maps 200 to a cached success", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(200, { attemptId: "a1", evaluation, cached: true }));
    expect(res.ok && res.cached).toBe(true);
  });

  it("maps 400 to a validation error", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(400, { error: "Please check the highlighted fields." }));
    expect(res).toMatchObject({ ok: false, kind: "validation" });
  });

  it("maps 401 to unauthorized", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(401, { error: "Sign in to continue." }));
    expect(res).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("maps 404 (foreign or missing topic) to notFound", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(404, { error: "Not found" }));
    expect(res).toMatchObject({ ok: false, kind: "notFound" });
  });

  it("maps 409 to a duplicate submission", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(409, { error: "This request already exists." }));
    expect(res).toMatchObject({ ok: false, kind: "duplicate" });
  });

  it("maps 429 to rate limited and keeps retryAfterSeconds", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(429, { error: "Slow down.", retryAfterSeconds: 30 }));
    expect(res).toMatchObject({ ok: false, kind: "rateLimited", retryAfterSeconds: 30 });
  });

  it("maps 503 to evaluation unavailable", async () => {
    const res = await submitExplanationRequest(body(), jsonFetch(503, { error: "Your explanation is saved, but evaluation is unavailable." }));
    expect(res).toMatchObject({ ok: false, kind: "evalUnavailable" });
  });

  it("maps a thrown fetch to a network error", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const res = await submitExplanationRequest(body(), failing);
    expect(res).toMatchObject({ ok: false, kind: "network" });
  });

  it("posts the body as JSON to /api/attempts", async () => {
    const f = jsonFetch(201, { attemptId: "a1", evaluation, cached: false });
    const b = body();
    await submitExplanationRequest(b, f);
    expect(f).toHaveBeenCalledWith(
      "/api/attempts",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
        body: JSON.stringify(b),
      })
    );
  });
});