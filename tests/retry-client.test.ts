import { describe, it, expect, vi } from "vitest";
import { newRetryKey, retryEvaluationRequest } from "../src/lib/retry-client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fetchReturning(body: unknown, status: number) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  );
}

const sampleEvaluation = {
  strengths: ["s"],
  gaps: ["g"],
  summary: "ok",
  followUpQuestion: "q",
  matchScore: 80,
  needsMoreContext: false,
};

describe("newRetryKey", () => {
  it("produces a v4-style uuid", () => {
    expect(newRetryKey()).toMatch(UUID_RE);
  });
});

describe("retryEvaluationRequest", () => {
  it("returns the evaluation on success", async () => {
    const fetchImpl = fetchReturning({ attemptId: "a1", evaluation: sampleEvaluation, cached: false }, 200);
    const result = await retryEvaluationRequest("a1", "k1", fetchImpl);
    expect(result).toEqual({ ok: true, attemptId: "a1", evaluation: sampleEvaluation, cached: false });
  });

  it("posts the retry key to the attempt's retry route and attaches the token", async () => {
    const fetchImpl = fetchReturning({ attemptId: "a1", evaluation: sampleEvaluation, cached: false }, 200);
    await retryEvaluationRequest("a1", "key-123", fetchImpl, "tok-abc");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/attempts/a1/retry");
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-abc");
    expect(JSON.parse((init?.body as string) ?? "{}")).toEqual({ retryKey: "key-123" });
  });

  it("maps 401 to unauthorized", async () => {
    const result = await retryEvaluationRequest("a1", "k", fetchReturning({ error: "Sign in." }, 401));
    expect(result).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("maps 404 to notFound", async () => {
    const result = await retryEvaluationRequest("a1", "k", fetchReturning({ error: "nope" }, 404));
    expect(result).toMatchObject({ ok: false, kind: "notFound" });
  });

  it("maps 429 to rateLimited with retryAfterSeconds", async () => {
    const result = await retryEvaluationRequest("a1", "k", fetchReturning({ error: "slow", retryAfterSeconds: 3600 }, 429));
    expect(result).toMatchObject({ ok: false, kind: "rateLimited", retryAfterSeconds: 3600 });
  });

  it("maps 503 to evalUnavailable", async () => {
    const result = await retryEvaluationRequest("a1", "k", fetchReturning({ error: "down" }, 503));
    expect(result).toMatchObject({ ok: false, kind: "evalUnavailable" });
  });

  it("maps a network failure to network", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    const result = await retryEvaluationRequest("a1", "k", fetchImpl);
    expect(result).toMatchObject({ ok: false, kind: "network" });
  });
});