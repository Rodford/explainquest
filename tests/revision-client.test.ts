import { describe, it, expect, vi } from "vitest";
import { submitRevisionRequest, type RevisionBody } from "../src/lib/revision-client";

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
  matchScore: 90,
  needsMoreContext: false,
};

const body: RevisionBody = { requestKey: "k1", explanation: "A revised explanation.", difficulty: "beginner" };

describe("submitRevisionRequest", () => {
  it("returns the new evaluation on success", async () => {
    const fetchImpl = fetchReturning({ attemptId: "rev1", evaluation: sampleEvaluation, cached: false }, 201);
    const result = await submitRevisionRequest("orig1", body, fetchImpl);
    expect(result).toEqual({ ok: true, attemptId: "rev1", evaluation: sampleEvaluation, cached: false });
  });

  it("posts to the original attempt's revision route with the token and body", async () => {
    const fetchImpl = fetchReturning({ attemptId: "rev1", evaluation: sampleEvaluation, cached: false }, 201);
    await submitRevisionRequest("orig1", body, fetchImpl, "tok-abc");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/attempts/orig1/revision");
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-abc");
    expect(JSON.parse((init?.body as string) ?? "{}")).toEqual(body);
  });

  it("maps 404 to notFound (mismatched or missing original)", async () => {
    const result = await submitRevisionRequest("orig1", body, fetchReturning({ error: "nope" }, 404));
    expect(result).toMatchObject({ ok: false, kind: "notFound" });
  });

  it("maps 401 to unauthorized", async () => {
    const result = await submitRevisionRequest("orig1", body, fetchReturning({ error: "signin" }, 401));
    expect(result).toMatchObject({ ok: false, kind: "unauthorized" });
  });

  it("maps 429 to rateLimited with retryAfterSeconds", async () => {
    const result = await submitRevisionRequest("orig1", body, fetchReturning({ error: "slow", retryAfterSeconds: 3600 }, 429));
    expect(result).toMatchObject({ ok: false, kind: "rateLimited", retryAfterSeconds: 3600 });
  });

  it("maps 503 to evalUnavailable", async () => {
    const result = await submitRevisionRequest("orig1", body, fetchReturning({ error: "down" }, 503));
    expect(result).toMatchObject({ ok: false, kind: "evalUnavailable" });
  });

  it("maps a network failure to network", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    const result = await submitRevisionRequest("orig1", body, fetchImpl);
    expect(result).toMatchObject({ ok: false, kind: "network" });
  });
});