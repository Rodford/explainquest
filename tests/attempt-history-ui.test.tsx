// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import AttemptHistory from "../src/components/history/AttemptHistory";
import type { AttemptResult, HistoryItem, HistoryResult } from "../src/lib/history-client";

afterEach(cleanup);

const scored = {
  strengths: ["Clear explanation of the condition check."],
  gaps: ["No mention of infinite loops."],
  summary: "A good explanation.",
  followUpQuestion: "What stops the loop?",
  matchScore: 82,
  needsMoreContext: false,
};

const oneItem: HistoryItem = {
  id: "a1",
  topicId: "t1",
  topicTitle: "Loops",
  difficulty: "beginner",
  status: "completed",
  createdAt: "2026-12-04T09:15:00Z",
};

function renderHistory(
  loadHistory: (topicId: string) => Promise<HistoryResult>,
  loadAttempt?: (id: string) => Promise<AttemptResult>
) {
  return render(
    <AttemptHistory
      topicId="t1"
      topicTitle="Loops"
      loadHistory={loadHistory}
      loadAttempt={loadAttempt ?? (async () => ({ ok: true, attempt: { ...oneItem, explanation: "x", evaluation: scored } }))}
    />
  );
}

describe("AttemptHistory", () => {
  it("lists saved attempts newest first with their status", async () => {
    const loadHistory = async (): Promise<HistoryResult> => ({
      ok: true,
      nextOffset: null,
      items: [
        { ...oneItem, id: "a2", difficulty: "intermediate", status: "completed", createdAt: "2026-12-05T15:30:00Z" },
        { ...oneItem, id: "a1", status: "processing" },
      ],
    });
    renderHistory(loadHistory);
    await screen.findByText("Completed");
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveTextContent("Completed");
    expect(buttons[1]).toHaveTextContent("Processing");
  });

  it("shows a no-attempts message for an empty topic", async () => {
    const loadHistory = async (): Promise<HistoryResult> => ({ ok: true, items: [], nextOffset: null });
    renderHistory(loadHistory);
    expect(await screen.findByText(/no attempts yet/i)).toBeInTheDocument();
  });

  it("shows the explanation and reused feedback when an attempt is selected", async () => {
    const loadHistory = async (): Promise<HistoryResult> => ({ ok: true, nextOffset: null, items: [oneItem] });
    const loadAttempt = async (): Promise<AttemptResult> => ({
      ok: true,
      attempt: { ...oneItem, explanation: "A while loop checks its condition before each pass.", evaluation: scored },
    });
    renderHistory(loadHistory, loadAttempt);
    fireEvent.click(await screen.findByRole("button"));
    expect(await screen.findByText("A while loop checks its condition before each pass.")).toBeInTheDocument();
    expect(screen.getByText("Coverage signal")).toBeInTheDocument();
    expect(screen.getByText("Clear explanation of the condition check.")).toBeInTheDocument();
  });

  it("shows a context request and no score for a needs-more-context attempt", async () => {
    const loadHistory = async (): Promise<HistoryResult> => ({ ok: true, nextOffset: null, items: [oneItem] });
    const nmc = { ...scored, matchScore: null, needsMoreContext: true, summary: "Need more notes.", followUpQuestion: "Add more notes." };
    const loadAttempt = async (): Promise<AttemptResult> => ({ ok: true, attempt: { ...oneItem, explanation: "Short.", evaluation: nmc } });
    renderHistory(loadHistory, loadAttempt);
    fireEvent.click(await screen.findByRole("button"));
    await screen.findByText(/more context needed/i);
    expect(screen.queryByText("Coverage signal")).toBeNull();
  });

  it("surfaces a failed history read with a working retry", async () => {
    const loadHistory = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: "unknown", message: "Couldn't load history." })
      .mockResolvedValueOnce({ ok: true, nextOffset: null, items: [oneItem] }) as unknown as (t: string) => Promise<HistoryResult>;
    renderHistory(loadHistory);
    expect(await screen.findByText("Couldn't load history.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Completed")).toBeInTheDocument();
  });
});