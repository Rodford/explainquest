// Read-side wiring for the attempt history (EXQ-21). Calls the existing
// /api/attempts/history and /api/attempts/[id] endpoints and normalizes the
// snake_case database rows into the camelCase shapes the UI uses. Separate from
// the component so the read + mapping logic is unit-testable without React.

import type { Evaluation } from "@/lib/validation";

export type HistoryItem = {
  id: string;
  topicId: string;
  topicTitle: string;
  difficulty: string;
  status: string;
  createdAt: string;
};

export type AttemptDetail = {
  id: string;
  topicId: string;
  topicTitle: string;
  explanation: string;
  difficulty: string;
  status: string;
  createdAt: string;
  evaluation: Evaluation | null;
};

type ErrorKind = "unauthorized" | "forbidden" | "notFound" | "network" | "unknown";

export type HistoryResult =
  | { ok: true; items: HistoryItem[]; nextOffset: number | null }
  | { ok: false; kind: ErrorKind; message: string };

export type AttemptResult =
  | { ok: true; attempt: AttemptDetail }
  | { ok: false; kind: ErrorKind; message: string };

type RawEvaluation =
  | {
      strengths?: string[];
      gaps?: string[];
      feedback_text?: string;
      follow_up_question?: string;
      match_score?: number | null;
      needs_more_context?: boolean;
    }
  | null
  | undefined;

// The database stores evaluations in snake_case; the UI's Evaluation type and the
// shared EvaluationResult component use camelCase. Map here so the read path can
// reuse the same feedback rendering as the submission flow (EXQ-14).
function toEvaluation(raw: RawEvaluation): Evaluation | null {
  if (!raw) return null;
  return {
    strengths: raw.strengths ?? [],
    gaps: raw.gaps ?? [],
    summary: raw.feedback_text ?? "",
    followUpQuestion: raw.follow_up_question ?? "",
    matchScore: raw.match_score ?? null,
    needsMoreContext: Boolean(raw.needs_more_context),
  };
}

function authHeaders(accessToken?: string): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

function mapError(status: number, serverMessage: string | null): { kind: ErrorKind; message: string } {
  switch (status) {
    case 401:
      return { kind: "unauthorized", message: serverMessage ?? "Sign in to view your attempts." };
    case 403:
      return { kind: "forbidden", message: serverMessage ?? "You can only view your own attempts." };
    case 404:
      return { kind: "notFound", message: serverMessage ?? "That attempt couldn't be found." };
    default:
      return { kind: "unknown", message: serverMessage ?? "Couldn't load your attempt history." };
  }
}

export async function fetchAttemptHistory(
  topicId: string,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<HistoryResult> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/attempts/history?topicId=${encodeURIComponent(topicId)}`, {
      method: "GET",
      headers: authHeaders(accessToken),
    });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }

  let data: { items?: unknown[]; nextOffset?: number | null; error?: string } | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    return { ok: false, ...mapError(response.status, typeof data?.error === "string" ? data.error : null) };
  }

  const rawItems = Array.isArray(data?.items) ? data!.items : [];
  const items: HistoryItem[] = rawItems.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ""),
      topicId: String(r.topic_id ?? ""),
      topicTitle: String(r.topic_title_snapshot ?? ""),
      difficulty: String(r.difficulty ?? ""),
      status: String(r.status ?? ""),
      createdAt: String(r.created_at ?? ""),
    };
  });

  return { ok: true, items, nextOffset: typeof data?.nextOffset === "number" ? data.nextOffset : null };
}

export async function fetchAttemptDetail(
  attemptId: string,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<AttemptResult> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/attempts/${encodeURIComponent(attemptId)}`, {
      method: "GET",
      headers: authHeaders(accessToken),
    });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const msg = data && typeof data.error === "string" ? (data.error as string) : null;
    return { ok: false, ...mapError(response.status, msg) };
  }

  const d = data ?? {};
  const attempt: AttemptDetail = {
    id: String(d.id ?? ""),
    topicId: String(d.topic_id ?? ""),
    topicTitle: String(d.topic_title_snapshot ?? ""),
    explanation: String(d.explanation_text ?? ""),
    difficulty: String(d.difficulty ?? ""),
    status: String(d.status ?? ""),
    createdAt: String(d.created_at ?? ""),
    evaluation: toEvaluation(d.evaluation as RawEvaluation),
  };

  return { ok: true, attempt };
}

// Canned reads for building and demoing the UI before real auth is wired.
export type HistoryScenario = "twoAttempts" | "empty" | "readFailure";

export function makeMockHistory(scenario: HistoryScenario, delayMs = 500) {
  const scored: Evaluation = {
    strengths: ["Clearly explains how the loop condition is checked each pass."],
    gaps: ["Doesn't cover the infinite-loop case."],
    summary: "A solid explanation of how a while loop runs.",
    followUpQuestion: "What happens if the condition never becomes false?",
    matchScore: 82,
    needsMoreContext: false,
  };
  const needsContext: Evaluation = {
    strengths: ["An explanation was submitted for evaluation."],
    gaps: ["There are not enough reference notes to assess understanding."],
    summary: "More reference notes are needed before an accurate evaluation can be completed.",
    followUpQuestion: "Can you add more detailed reference notes about this topic?",
    matchScore: null,
    needsMoreContext: true,
  };

  const items: HistoryItem[] = [
    { id: "a2", topicId: "t1", topicTitle: "Loops", difficulty: "intermediate", status: "completed", createdAt: "2026-12-05T15:30:00Z" },
    { id: "a1", topicId: "t1", topicTitle: "Loops", difficulty: "beginner", status: "completed", createdAt: "2026-12-04T09:15:00Z" },
  ];

  const details: Record<string, AttemptDetail> = {
    a2: { id: "a2", topicId: "t1", topicTitle: "Loops", explanation: "A while loop keeps running its body while the condition stays true.", difficulty: "intermediate", status: "completed", createdAt: "2026-12-05T15:30:00Z", evaluation: needsContext },
    a1: { id: "a1", topicId: "t1", topicTitle: "Loops", explanation: "A while loop checks its condition, and if it's true it runs the body, then checks again.", difficulty: "beginner", status: "completed", createdAt: "2026-12-04T09:15:00Z", evaluation: scored },
  };

  const wait = () => new Promise((r) => setTimeout(r, delayMs));

  return {
    async loadHistory(): Promise<HistoryResult> {
      await wait();
      if (scenario === "readFailure") return { ok: false, kind: "unknown", message: "Couldn't load your attempt history. Try again." };
      if (scenario === "empty") return { ok: true, items: [], nextOffset: null };
      return { ok: true, items, nextOffset: null };
    },
    async loadAttempt(id: string): Promise<AttemptResult> {
      await wait();
      const d = details[id];
      if (!d) return { ok: false, kind: "notFound", message: "That attempt couldn't be found." };
      return { ok: true, attempt: d };
    },
  };
}