// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import ExplanationWorkspace from "../src/components/explain/ExplanationWorkspace";
import { ToastProvider } from "../src/components/toast/ToastProvider";
import { MAX_EXPLANATION_CHARS, type SubmissionBody, type SubmitResult } from "../src/lib/submit-client";

afterEach(cleanup);

const evaluation = {
  strengths: ["Explains the loop condition clearly."],
  gaps: ["Does not mention infinite loops."],
  summary: "A good start.",
  followUpQuestion: "What stops the loop?",
  matchScore: 72,
  needsMoreContext: false,
};

function renderWorkspace(submit: (body: SubmissionBody) => Promise<SubmitResult>) {
  return render(
    <ToastProvider>
      <ExplanationWorkspace
        topicId="11111111-1111-1111-1111-111111111111"
        topicTitle="Loops"
        referenceNotes="A while loop checks its condition before running the body."
        submit={submit}
      />
    </ToastProvider>
  );
}

function typeExplanation(value: string) {
  fireEvent.change(screen.getByLabelText("Your explanation of Loops"), { target: { value } });
}

const submitButton = () => screen.getByRole("button", { name: "Submit for feedback" });

describe("ExplanationWorkspace", () => {
  it("renders the topic, difficulty choices, reference notes, and editor", () => {
    renderWorkspace(vi.fn());
    expect(screen.getByRole("heading", { name: "Explain: Loops" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Beginner" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Intermediate" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your explanation of Loops")).toBeInTheDocument();
    expect(screen.getByText("A while loop checks its condition before running the body.")).toBeInTheDocument();
  });

  it("disables submit for empty, whitespace-only, and over-limit text", () => {
    const submit = vi.fn();
    renderWorkspace(submit);
    expect(submitButton()).toBeDisabled();

    typeExplanation("   \n   ");
    expect(submitButton()).toBeDisabled();

    typeExplanation("a".repeat(MAX_EXPLANATION_CHARS + 1));
    expect(submitButton()).toBeDisabled();

    typeExplanation("A while loop repeats its body while the condition is true.");
    expect(submitButton()).toBeEnabled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("disables submit while a submission is pending", async () => {
    let resolve!: (r: SubmitResult) => void;
    const submit = vi.fn(() => new Promise<SubmitResult>((r) => (resolve = r)));
    renderWorkspace(submit);

    typeExplanation("A while loop repeats its body while the condition is true.");
    fireEvent.click(submitButton());

    expect(screen.getByRole("button", { name: "Evaluating..." })).toBeDisabled();

    resolve({ ok: true, attemptId: "a1", evaluation, cached: false });
    await waitFor(() => expect(submitButton()).toBeEnabled());
  });

  it("shows strengths, gaps, and a coverage signal on success", async () => {
    const submit = vi.fn(async () => ({ ok: true, attemptId: "a1", evaluation, cached: false }) as SubmitResult);
    renderWorkspace(submit);

    typeExplanation("A while loop checks its condition before each pass and repeats the body.");
    fireEvent.click(submitButton());

    const heading = await screen.findByText("Coverage signal");
    const panel = heading.closest("section") as HTMLElement;
    expect(within(panel).getByText("72")).toBeInTheDocument();
    expect(within(panel).getByText("Explains the loop condition clearly.")).toBeInTheDocument();
    expect(within(panel).getByText("Does not mention infinite loops.")).toBeInTheDocument();
  });

  it("shows a context request and no numeric score when more context is needed", async () => {
    const nmc = {
      ...evaluation,
      matchScore: 0,
      needsMoreContext: true,
      summary: "Not enough notes.",
      followUpQuestion: "Add more reference notes about loops.",
    };
    const submit = vi.fn(async () => ({ ok: true, attemptId: "a2", evaluation: nmc, cached: false }) as SubmitResult);
    renderWorkspace(submit);

    typeExplanation("A while loop repeats while the condition holds true, again and again.");
    fireEvent.click(submitButton());

    await screen.findByText(/more context needed/i);
    expect(screen.queryByText("Coverage signal")).toBeNull();
  });

  it("keeps the draft and restores controls when evaluation fails", async () => {
    const draft = "A while loop checks its condition before each pass of the body.";
    const submit = vi.fn(async () => ({ ok: false, kind: "evalUnavailable", message: "Your explanation is saved, but evaluation is unavailable." }) as SubmitResult);
    renderWorkspace(submit);

    typeExplanation(draft);
    fireEvent.click(submitButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("evaluation is unavailable");
    expect(screen.getByLabelText("Your explanation of Loops")).toHaveValue(draft);
    expect(submitButton()).toBeEnabled();
  });
});