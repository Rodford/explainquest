// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import AttemptHistory from "../src/components/history/AttemptHistory";
import type { AttemptResult, HistoryResult } from "../src/lib/history-client";
import type { RetryResult } from "../src/lib/retry-client";
import type { RevisionResult } from "../src/lib/revision-client";

afterEach(cleanup);

const scored = { strengths: ["s"], gaps: ["g"], summary: "A saved evaluation.", followUpQuestion: "What stops this loop?", matchScore: 80, needsMoreContext: false };
const revised = { strengths: ["better"], gaps: [], summary: "A stronger revision.", followUpQuestion: "q2", matchScore: 92, needsMoreContext: false };

function historyWith(status: string): (topicId: string) => Promise<HistoryResult> {
  return async () => ({
    ok: true,
    nextOffset: null,
    items: [{ id: "a1", topicId: "t1", topicTitle: "Loops", difficulty: "beginner", status, createdAt: "2026-12-04T09:15:00Z" }],
  });
}

describe("AttemptHistory actions (EXQ-108/109 wiring)", () => {
  it("handles old feedback with no question while revising", async () => {
    const loadAttempt = async (): Promise<AttemptResult> => ({
      ok: true,
      attempt: { id: "a1", topicId: "t1", topicTitle: "Loops", explanation: "Loops repeat.", difficulty: "beginner", status: "completed", createdAt: "2026-12-04T09:15:00Z", evaluation: {...scored, followUpQuestion: " "} },
    });
    render(<AttemptHistory topicId="t1" topicTitle="Loops" loadHistory={historyWith("completed")} loadAttempt={loadAttempt} />);
    fireEvent.click(await screen.findByRole("button", { name: /completed/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Revise this attempt" }));
    expect(screen.getByText(/No follow-up question was saved/)).toBeInTheDocument();
  });

  it("offers Retry for a failed attempt and shows the new evaluation", async () => {
    const loadAttempt = async (): Promise<AttemptResult> => ({
      ok: true,
      attempt: { id: "a1", topicId: "t1", topicTitle: "Loops", explanation: "Original failed explanation.", difficulty: "beginner", status: "failed", createdAt: "2026-12-04T09:15:00Z", evaluation: null },
    });
    const retry = vi.fn(async (): Promise<RetryResult> => ({ ok: true, attemptId: "a1", evaluation: scored, cached: false }));

    render(<AttemptHistory topicId="t1" topicTitle="Loops" loadHistory={historyWith("failed")} loadAttempt={loadAttempt} retry={retry} />);

    fireEvent.click(await screen.findByRole("button", { name: /failed/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry evaluation" }));

    expect(await screen.findByText("A saved evaluation.")).toBeInTheDocument();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("offers Revise for a completed attempt and shows the revised evaluation", async () => {
    const loadAttempt = async (): Promise<AttemptResult> => ({
      ok: true,
      attempt: { id: "a1", topicId: "t1", topicTitle: "Loops", explanation: "A completed explanation.", difficulty: "beginner", status: "completed", createdAt: "2026-12-04T09:15:00Z", evaluation: scored },
    });
    const submitRevision = vi.fn(async (): Promise<RevisionResult> => ({ ok: true, attemptId: "rev1", evaluation: revised, cached: false }));

    render(<AttemptHistory topicId="t1" topicTitle="Loops" loadHistory={historyWith("completed")} loadAttempt={loadAttempt} submitRevision={submitRevision} />);

    fireEvent.click(await screen.findByRole("button", { name: /completed/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Revise this attempt" }));

    expect(screen.getByText("What stops this loop?")).toBeInTheDocument();
    const editor = screen.getByLabelText("Your revised explanation of Loops");
    fireEvent.change(editor, { target: { value: "An improved explanation that closes the gap nicely." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit revision" }));

    expect(await screen.findByText("A stronger revision.")).toBeInTheDocument();
    expect(submitRevision).toHaveBeenCalledTimes(1);
  });
});