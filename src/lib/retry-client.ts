// Client-side wiring for evaluation recovery (EXQ-108).
// retryEvaluationRequest() POSTs to /api/attempts/[id]/retry and normalizes every
// response into one RetryResult the UI can switch on. The retry route already
// exists and is tested (tests/retry-route.test.ts); this is the browser side.
// Server contract: body { retryKey: uuid }; success { attemptId, evaluation, cached }.

import type { Evaluation } from "@/lib/validation";

export type RetryBody = { retryKey: string };

export type RetryResult =
  | { ok: true; attemptId: string; evaluation: Evaluation; cached: boolean }
  | {
      ok: false;
      kind:
        | "validation"
        | "unauthorized"
        | "notFound"
        | "duplicate"
        | "rateLimited"
        | "evalUnavailable"
        | "network"
        | "unknown";
      message: string;
      retryAfterSeconds?: number;
    };

// A v4-style key so the server can dedupe concurrent retries (the route's
// strictObject expects exactly { retryKey }). Prefers the platform UUID generator.
export function newRetryKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function retryEvaluationRequest(
  attemptId: string,
  retryKey: string,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<RetryResult> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/attempts/${encodeURIComponent(attemptId)}/retry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ retryKey }),
    });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }

  let data:
    | { error?: string; retryAfterSeconds?: number; attemptId?: string; evaluation?: Evaluation; cached?: boolean }
    | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.ok) {
    return {
      ok: true,
      attemptId: data?.attemptId ?? attemptId,
      evaluation: data?.evaluation as Evaluation,
      cached: Boolean(data?.cached),
    };
  }

  const serverMessage = typeof data?.error === "string" ? data.error : null;

  switch (response.status) {
    case 400:
      return { ok: false, kind: "validation", message: serverMessage ?? "That retry request wasn't valid." };
    case 401:
      return { ok: false, kind: "unauthorized", message: serverMessage ?? "Sign in to retry this evaluation." };
    case 404:
      return { ok: false, kind: "notFound", message: serverMessage ?? "That attempt couldn't be found." };
    case 409:
      return { ok: false, kind: "duplicate", message: serverMessage ?? "This retry is already in progress or finished. Refresh to see the latest result." };
    case 429:
      return {
        ok: false,
        kind: "rateLimited",
        message: serverMessage ?? "You've hit the evaluation limit. Try again a little later.",
        retryAfterSeconds: typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined,
      };
    case 503:
      return { ok: false, kind: "evalUnavailable", message: serverMessage ?? "Evaluation is still unavailable. Your explanation is saved." };
    default:
      return { ok: false, kind: "unknown", message: serverMessage ?? "Something went wrong. Your explanation is still saved." };
  }
}

// Canned responses for building/demoing the recovery UI before real auth + AI.
export type MockRetryScenario = "success" | "unauthorized" | "rateLimited" | "evalUnavailable";

export function makeMockRetry(
  scenario: MockRetryScenario,
  delayMs = 1000
): (attemptId: string, retryKey: string) => Promise<RetryResult> {
  return async (attemptId: string) => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    switch (scenario) {
      case "success":
        return {
          ok: true,
          cached: false,
          attemptId,
          evaluation: {
            strengths: ["Clearly describes how the loop condition is checked each pass."],
            gaps: ["Doesn't mention the infinite-loop risk if the condition never changes."],
            summary: "A solid explanation of how a while loop works.",
            followUpQuestion: "What happens if the condition is never updated inside the body?",
            matchScore: 81,
            needsMoreContext: false,
          },
        };
      case "unauthorized":
        return { ok: false, kind: "unauthorized", message: "Sign in to retry this evaluation." };
      case "rateLimited":
        return { ok: false, kind: "rateLimited", message: "You've hit the evaluation limit. Try again a little later.", retryAfterSeconds: 3600 };
      case "evalUnavailable":
        return { ok: false, kind: "evalUnavailable", message: "Evaluation is still unavailable. Your explanation is saved." };
    }
  };
}