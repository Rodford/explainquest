// Client-side wiring for the explanation submission workflow (EXQ-14).
// The browser calls submitExplanationRequest(), which POSTs to /api/attempts and
// normalizes every server response into one SubmitResult the UI can switch on.
// Kept separate from the component so the request/response logic is testable
// without React. Server contract: src/lib/validation.ts (explanationSchema) and
// src/lib/submission.ts (the server-side submitExplanation orchestrator).

import type { Evaluation } from "@/lib/validation";

// One shared documented maximum for the explanation text. Must match the server
// bound in explanationSchema (explanation: string ... max). The test file pins
// this against the schema at the maximum and maximum+1 boundaries so the browser
// and the API can never disagree.
export const MAX_EXPLANATION_CHARS = 10000;

export type Difficulty = "beginner" | "intermediate";

export type SubmissionBody = {
  topicId: string;
  requestKey: string;
  questId?: string;
  explanation: string;
  difficulty: Difficulty;
  priorAttemptId: string | null;
};

// A discriminated union instead of thrown errors: the UI needs to render a
// specific message and keep the draft for every failure, which is easier to
// handle as data than as exceptions.
export type SubmitResult =
  | { ok: true; attemptId: string; evaluation: Evaluation; cached: boolean }
  | {
      ok: false;
      kind:
        | "validation"
        | "duplicate"
        | "unauthorized"
        | "forbidden"
        | "notFound"
        | "rateLimited"
        | "evalUnavailable"
        | "network"
        | "unknown";
      message: string;
      retryAfterSeconds?: number;
    };

// Browser-side validation mirroring the server's non-empty + max rules. Zod
// trims before measuring, so we validate the trimmed length too.
export type DraftCheck = { ok: true } | { ok: false; reason: string };

export function checkExplanation(text: string): DraftCheck {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: "Write an explanation before submitting." };
  }
  if (trimmed.length > MAX_EXPLANATION_CHARS) {
    return {
      ok: false,
      reason: `Keep your explanation under ${MAX_EXPLANATION_CHARS.toLocaleString()} characters.`,
    };
  }
  return { ok: true };
}

// A v4-style request key. Prefers the platform UUID generator and falls back for
// environments where crypto.randomUUID isn't available (older browsers on
// non-secure origins, some test runtimes).
export function newRequestKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function submitExplanationRequest(
  body: SubmissionBody,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<SubmitResult> {
  let response: Response;
  try {
    response = await fetchImpl("/api/attempts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      kind: "network",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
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
      attemptId: data?.attemptId ?? "",
      evaluation: data?.evaluation as Evaluation,
      cached: Boolean(data?.cached),
    };
  }

  const serverMessage = typeof data?.error === "string" ? data.error : null;

  switch (response.status) {
    case 400:
      return { ok: false, kind: "validation", message: serverMessage ?? "Please check your explanation and try again." };
    case 401:
      return { ok: false, kind: "unauthorized", message: serverMessage ?? "Sign in to submit an explanation." };
    case 403:
      return { ok: false, kind: "forbidden", message: serverMessage ?? "You can only submit explanations for your own topics." };
    case 404:
      return { ok: false, kind: "notFound", message: serverMessage ?? "That topic couldn't be found." };
    case 409:
      return { ok: false, kind: "duplicate", message: serverMessage ?? "This explanation was already submitted. Open the saved attempt to see its feedback." };
    case 429:
      return {
        ok: false,
        kind: "rateLimited",
        message: serverMessage ?? "You've hit the evaluation limit. Try again a little later.",
        retryAfterSeconds: typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined,
      };
    case 503:
      return { ok: false, kind: "evalUnavailable", message: serverMessage ?? "Your explanation is saved, but evaluation is unavailable right now." };
    default:
      return { ok: false, kind: "unknown", message: serverMessage ?? "Something went wrong. Your explanation was not submitted." };
  }
}

// Canned responses for building and demoing the UI before real auth and the AI
// evaluator are wired (the card calls for mocking these payloads). Pass the
// returned function to <ExplanationWorkspace submit={...} /> to drive each path.
export type MockScenario =
  | "success"
  | "needsMoreContext"
  | "evalUnavailable"
  | "duplicate"
  | "unauthorized";

export function makeMockSubmit(
  scenario: MockScenario,
  delayMs = 1200
): (body: SubmissionBody) => Promise<SubmitResult> {
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    switch (scenario) {
      case "success":
        return {
          ok: true,
          cached: false,
          attemptId: "mock-attempt-success",
          evaluation: {
            strengths: [
              "Clearly describes that a while loop checks its condition before each pass.",
              "Uses a concrete example to show the body repeating.",
            ],
            gaps: [
              "Doesn't mention what happens when the condition is false from the start.",
              "Could note the risk of an infinite loop if the condition never changes.",
            ],
            summary: "A solid, mostly complete explanation of how a while loop works.",
            followUpQuestion: "What happens if the loop condition is never updated inside the body?",
            matchScore: 78,
            needsMoreContext: false,
          },
        };
      case "needsMoreContext":
        return {
          ok: true,
          cached: false,
          attemptId: "mock-attempt-context",
          evaluation: {
            strengths: ["An explanation was submitted for evaluation."],
            gaps: ["There are not enough reference notes to assess understanding."],
            summary: "More reference notes are needed before an accurate evaluation can be completed. The score has not been assessed.",
            followUpQuestion: "Can you add more detailed reference notes about this topic?",
            matchScore: 0,
            needsMoreContext: true,
          },
        };
      case "evalUnavailable":
        return { ok: false, kind: "evalUnavailable", message: "Your explanation is saved, but evaluation is unavailable right now." };
      case "duplicate":
        return { ok: false, kind: "duplicate", message: "This explanation was already submitted. Open the saved attempt to see its feedback." };
      case "unauthorized":
        return { ok: false, kind: "unauthorized", message: "Sign in to submit an explanation." };
    }
  };
}