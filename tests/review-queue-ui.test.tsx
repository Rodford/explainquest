// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// next/link needs no router context for this test; render it as a plain anchor so
// we can assert the Practice Now destination.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

import ReviewQueue from "../src/components/review/ReviewQueue";
import type { ReviewQueueResult } from "../src/lib/review-queue-client";
import type { ReviewQueueItem } from "../src/lib/review-queue";

afterEach(cleanup);

function item(overrides: Partial<ReviewQueueItem>): ReviewQueueItem {
  return {
    topic_id: "t1",
    user_id: "u1",
    subject_id: "s1",
    topic_title: "Loops",
    topic_created_at: "2026-12-01T00:00:00Z",
    latest_attempt_id: "a1",
    last_attempt_at: "2026-12-05T00:00:00Z",
    evaluated_attempt_id: "a1",
    latest_score: 80,
    needs_more_context: false,
    last_activity_at: "2026-12-05T00:00:00Z",
    has_low_score: false,
    is_stale: false,
    ...overrides,
  };
}

describe("ReviewQueue", () => {
  it("lists topics with a reason and a Practice now link to the explanation flow", async () => {
    const load = async (): Promise<ReviewQueueResult> => ({
      ok: true,
      items: [item({ topic_id: "t9", topic_title: "Recursion", has_low_score: true, latest_score: 58 })],
    });
    render(<ReviewQueue load={load} />);

    expect(await screen.findByText("Recursion")).toBeInTheDocument();
    expect(screen.getByText(/58/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /practice now/i })).toHaveAttribute("href", "/explain?topic=t9");
  });

  it("shows an empty state when nothing needs review", async () => {
    const load = async (): Promise<ReviewQueueResult> => ({ ok: true, items: [] });
    render(<ReviewQueue load={load} />);
    expect(await screen.findByText(/nothing to review/i)).toBeInTheDocument();
  });

  it("shows an error with a working retry", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: "unknown", message: "Couldn't load your review queue. Try again." })
      .mockResolvedValueOnce({ ok: true, items: [item({ topic_title: "Loops" })] }) as unknown as () => Promise<ReviewQueueResult>;
    render(<ReviewQueue load={load} />);

    expect(await screen.findByText("Couldn't load your review queue. Try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Loops")).toBeInTheDocument();
  });
});