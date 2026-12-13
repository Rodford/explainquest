// Client-side wiring for linked revisions (EXQ-109).
// submitRevisionRequest() POSTs to /api/attempts/[id]/revision and normalizes
// every response into one RevisionResult. The route derives the topic and the
// prior-attempt link server-side from the original attempt, so the browser only
// sends { requestKey, explanation, difficulty }. Server contract: revisionSchema
// = explanationSchema without topicId/priorAttemptId; success { attemptId,
// evaluation, cached }.

import type { Evaluation } from "@/lib/validation";

export type RevisionDifficulty = "beginner" | "intermediate";

export type RevisionBody = {
  requestKey: string;
  explanation: string;
  difficulty: RevisionDifficulty;
};

export type RevisionResult =
  | { ok: true; attemptId: string; evaluation: Evaluation; cached: boolean }
  | {
      ok: false;
      kind:
        | "validation"
        | "unauthorized"
        | "forbidden"
        | "notFound"
        | "duplicate"
        | "rateLimited"
        | "evalUnavailable"
        | "network"
        | "unknown";
      message: string;
      retryAfterSeconds?: number;
    };

export async function submitRevisionRequest(
  originalAttemptId: string,
  body: RevisionBody,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<RevisionResult> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/attempts/${encodeURIComponent(originalAttemptId)}/revision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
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
      attemptId: data?.attemptId ?? "",
      evaluation: data?.evaluation as Evaluation,
      cached: Boolean(data?.cached),
    };
  }

  const serverMessage = typeof data?.error === "string" ? data.error : null;

  switch (response.status) {
    case 400:
      return { ok: false, kind: "validation", message: serverMessage ?? "Please check your revision and try again." };
    case 401:
      return { ok: false, kind: "unauthorized", message: serverMessage ?? "Sign in to revise this explanation." };
    case 403:
      return { ok: false, kind: "forbidden", message: serverMessage ?? "You can only revise your own attempts." };
    case 404:
      return { ok: false, kind: "notFound", message: serverMessage ?? "The original attempt couldn't be found." };
    case 409:
      return { ok: false, kind: "duplicate", message: serverMessage ?? "This revision was already submitted. Open the saved attempt to see its feedback." };
    case 429:
      return {
        ok: false,
        kind: "rateLimited",
        message: serverMessage ?? "You've hit the evaluation limit. Try again a little later.",
        retryAfterSeconds: typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined,
      };
    case 503:
      return { ok: false, kind: "evalUnavailable", message: serverMessage ?? "Your revision is saved, but evaluation is unavailable right now." };
    default:
      return { ok: false, kind: "unknown", message: serverMessage ?? "Something went wrong. Your revision was not submitted." };
  }
}

// Canned responses for building/demoing the UI before real auth + AI are wired.
export type MockRevisionScenario = "success" | "notFound" | "rateLimited" | "evalUnavailable";

export function makeMockRevision(
  scenario: MockRevisionScenario,
  delayMs = 1000
): (originalAttemptId: string, body: RevisionBody) => Promise<RevisionResult> {
  return async (originalAttemptId: string) => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    switch (scenario) {
      case "success":
        return {
          ok: true,
          cached: false,
          attemptId: "revised-attempt",
          evaluation: {
            strengths: ["Adds the missing detail about when the condition is checked.", "Keeps the clear original framing."],
            gaps: ["Could still mention the infinite-loop case explicitly."],
            summary: "A stronger revision that closes most of the earlier gaps.",
            followUpQuestion: "What would make this loop stop on its own?",
            matchScore: 90,
            needsMoreContext: false,
          },
        };
      case "notFound":
        return { ok: false, kind: "notFound", message: "The original attempt couldn't be found." };
      case "rateLimited":
        return { ok: false, kind: "rateLimited", message: "You've hit the evaluation limit. Try again a little later.", retryAfterSeconds: 3600 };
      case "evalUnavailable":
        return { ok: false, kind: "evalUnavailable", message: "Your revision is saved, but evaluation is unavailable right now." };
    }
  };
}