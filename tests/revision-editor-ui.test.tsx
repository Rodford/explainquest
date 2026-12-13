// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import RevisionEditor from "../src/components/explain/RevisionEditor";
import type { RevisionBody, RevisionResult } from "../src/lib/revision-client";
import type { Evaluation } from "../src/lib/validation";

afterEach(cleanup);

const prior: Evaluation = {
  strengths: ["Explains the condition check."],
  gaps: ["No infinite-loop mention."],
  summary: "Good first pass.",
  followUpQuestion: "What stops it?",
  matchScore: 74,
  needsMoreContext: false,
};

const revised: Evaluation = {
  strengths: ["Closes the earlier gap."],
  gaps: [],
  summary: "A stronger revision.",
  followUpQuestion: "What would make it stop?",
  matchScore: 90,
  needsMoreContext: false,
};

const ORIGINAL = "A while loop runs while the condition is true.";

function renderEditor(submitRevision: (id: string, body: RevisionBody) => Promise<RevisionResult>) {
  return render(
    <RevisionEditor
      originalAttemptId="orig1"
      topicTitle="Loops"
      originalExplanation={ORIGINAL}
      originalDifficulty="beginner"
      priorEvaluation={prior}
      submitRevision={submitRevision}
    />
  );
}

const editor = () => screen.getByLabelText("Your revised explanation of Loops");
const submitBtn = () => screen.getByRole("button", { name: "Submit revision" });

describe("RevisionEditor", () => {
  it("loads the original explanation and shows the prior feedback", () => {
    renderEditor(vi.fn());
    expect(editor()).toHaveValue(ORIGINAL);
    expect(screen.getByText("Good first pass.")).toBeInTheDocument();
  });

  it("shows the new evaluation after a successful revision", async () => {
    const submitRevision = vi.fn(async (): Promise<RevisionResult> => ({ ok: true, attemptId: "rev1", evaluation: revised, cached: false }));
    renderEditor(submitRevision);

    fireEvent.change(editor(), {
      target: { value: "A while loop checks its condition before each pass, and stops when it is false." },
    });
    fireEvent.click(submitBtn());

    expect(await screen.findByText("A stronger revision.")).toBeInTheDocument();
  });

  it("preserves the edited text when the revision fails", async () => {
    const submitRevision = vi.fn(async (): Promise<RevisionResult> => ({ ok: false, kind: "evalUnavailable", message: "Evaluation unavailable." }));
    renderEditor(submitRevision);

    const edited = "An edited explanation that should survive a failure.";
    fireEvent.change(editor(), { target: { value: edited } });
    fireEvent.click(submitBtn());

    expect(await screen.findByRole("alert")).toHaveTextContent("Evaluation unavailable.");
    expect(editor()).toHaveValue(edited);
  });

  it("shows a notFound error when the original is missing", async () => {
    const submitRevision = vi.fn(async (): Promise<RevisionResult> => ({ ok: false, kind: "notFound", message: "The original attempt couldn't be found." }));
    renderEditor(submitRevision);

    fireEvent.click(submitBtn());

    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't be found");
  });
});