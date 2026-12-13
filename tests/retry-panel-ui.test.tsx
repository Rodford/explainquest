// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import RetryPanel from "../src/components/explain/RetryPanel";
import type { RetryResult } from "../src/lib/retry-client";

afterEach(cleanup);

const evaluation = {
  strengths: ["Explains the loop condition."],
  gaps: ["No mention of infinite loops."],
  summary: "A good retry result.",
  followUpQuestion: "What stops the loop?",
  matchScore: 81,
  needsMoreContext: false,
};

const EXPLANATION = "A while loop repeats while its condition is true.";

function renderPanel(retry: (attemptId: string, retryKey: string) => Promise<RetryResult>) {
  return render(<RetryPanel attemptId="a1" explanation={EXPLANATION} topicTitle="Loops" retry={retry} />);
}

const retryButton = () => screen.getByRole("button", { name: "Retry evaluation" });

describe("RetryPanel", () => {
  it("keeps the saved explanation visible with a Retry action", () => {
    renderPanel(vi.fn());
    expect(screen.getByText(EXPLANATION)).toBeInTheDocument();
    expect(retryButton()).toBeEnabled();
  });

  it("shows the new evaluation after a successful retry", async () => {
    const retry = vi.fn(async (): Promise<RetryResult> => ({ ok: true, attemptId: "a1", evaluation, cached: false }));
    renderPanel(retry);

    fireEvent.click(retryButton());

    expect(await screen.findByText("A good retry result.")).toBeInTheDocument();
  });

  it("prevents a second retry while one is in flight", async () => {
    let resolve: (r: RetryResult) => void = () => {};
    const pending = new Promise<RetryResult>((r) => {
      resolve = r;
    });
    const retry = vi.fn(() => pending);
    renderPanel(retry);

    fireEvent.click(retryButton());
    const busy = screen.getByRole("button", { name: "Retrying..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy); // ignored

    expect(retry).toHaveBeenCalledTimes(1);
    resolve({ ok: true, attemptId: "a1", evaluation, cached: false });
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
  });

  it("shows the cooldown message and blocks retry when rate limited", async () => {
    const retry = vi.fn(async (): Promise<RetryResult> => ({
      ok: false,
      kind: "rateLimited",
      message: "You've hit the evaluation limit.",
      retryAfterSeconds: 3600,
    }));
    renderPanel(retry);

    fireEvent.click(retryButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("You've hit the evaluation limit.");
    expect(screen.getByText(/try again in about 3600 seconds/i)).toBeInTheDocument();
    expect(retryButton()).toBeDisabled();
  });

  it("lets the student try again after a failed retry", async () => {
    const retry = vi.fn(async (): Promise<RetryResult> => ({ ok: false, kind: "evalUnavailable", message: "Still unavailable." }));
    renderPanel(retry);

    fireEvent.click(retryButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Still unavailable.");
    expect(retryButton()).toBeEnabled();
  });

  it("shows an error for an unauthorized retry", async () => {
    const retry = vi.fn(async (): Promise<RetryResult> => ({ ok: false, kind: "unauthorized", message: "Sign in to retry this evaluation." }));
    renderPanel(retry);

    fireEvent.click(retryButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to retry");
  });
});