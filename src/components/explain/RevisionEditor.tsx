"use client";

import { useRef, useState } from "react";
import { MAX_EXPLANATION_CHARS, checkExplanation, newRequestKey, type Difficulty } from "@/lib/submit-client";
import { submitRevisionRequest, type RevisionBody, type RevisionResult } from "@/lib/revision-client";
import EvaluationResult from "@/components/explain/EvaluationResult";
import type { Evaluation } from "@/lib/validation";

// Revise a saved explanation (EXQ-109). Loads the original explanation (prefilled,
// editable) and the prior feedback, submits a linked revision, and shows the new
// evaluation. The original attempt is untouched. submitRevision is injectable.

type Props = {
  originalAttemptId: string;
  topicTitle: string;
  originalExplanation: string;
  originalDifficulty?: string;
  priorEvaluation: Evaluation | null;
  submitRevision?: (originalAttemptId: string, body: RevisionBody) => Promise<RevisionResult>;
  getAccessToken?: () => string | undefined;
};

function normalizeDifficulty(value?: string): Difficulty {
  return value === "intermediate" ? "intermediate" : "beginner";
}

export default function RevisionEditor({
  originalAttemptId,
  topicTitle,
  originalExplanation,
  originalDifficulty,
  priorEvaluation,
  submitRevision,
  getAccessToken,
}: Props) {
  const [text, setText] = useState(originalExplanation);
  const [difficulty, setDifficulty] = useState<Difficulty>(normalizeDifficulty(originalDifficulty));
  const [pending, setPending] = useState(false);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestKeyRef = useRef<string>("");
  function currentRequestKey() {
    if (!requestKeyRef.current) requestKeyRef.current = newRequestKey();
    return requestKeyRef.current;
  }

  const trimmedLength = text.trim().length;
  const check = checkExplanation(text);
  const overLimit = trimmedLength > MAX_EXPLANATION_CHARS;
  const canSubmit = check.ok && !pending;

  function handleTextChange(next: string) {
    setText(next);
    // Edited text is a new revision: fresh idempotency key, clear a stale error.
    requestKeyRef.current = "";
    if (errorMessage) setErrorMessage(null);
  }

  async function handleSubmit() {
    if (!check.ok || pending) return;
    setPending(true);
    setErrorMessage(null);

    const body: RevisionBody = {
      requestKey: currentRequestKey(),
      explanation: text.trim(),
      difficulty,
    };

    const doSubmit =
      submitRevision ?? ((id: string, b: RevisionBody) => submitRevisionRequest(id, b, fetch, getAccessToken?.()));

    const result = await doSubmit(originalAttemptId, body);
    setPending(false);

    if (result.ok) {
      setEvaluation(result.evaluation);
      requestKeyRef.current = "";
      return;
    }
    // Failure keeps the edited text so nothing is lost.
    setErrorMessage(result.message);
  }

  if (evaluation) {
    return (
      <section className="panel">
        <p className="intro">Revision evaluated. Your original attempt is still saved in history.</p>
        <EvaluationResult evaluation={evaluation} />
      </section>
    );
  }

  return (
    <section className="panel">
      <h1>Revise: {topicTitle}</h1>
      <p className="intro">
        Edit your explanation and submit a revision. Your original attempt stays saved, and this
        creates a new linked attempt.
      </p>

      {priorEvaluation && (
        <>
          <span className="explain-field-label">Previous feedback</span>
          <EvaluationResult evaluation={priorEvaluation} />
        </>
      )}

      <span className="explain-field-label">Difficulty</span>
      <div className="explain-difficulty" role="radiogroup" aria-label="Difficulty">
        {(["beginner", "intermediate"] as const).map((level) => (
          <label key={level}>
            <input
              type="radio"
              name="revision-difficulty"
              value={level}
              checked={difficulty === level}
              disabled={pending}
              onChange={() => setDifficulty(level)}
            />
            {level === "beginner" ? "Beginner" : "Intermediate"}
          </label>
        ))}
      </div>

      <div className="explain-field-row">
        <label htmlFor="revision-explanation">Your revised explanation</label>
        <span className={`explain-count${overLimit ? " over" : ""}`} aria-live="polite">
          {trimmedLength.toLocaleString()} / {MAX_EXPLANATION_CHARS.toLocaleString()} characters
        </span>
      </div>

      <textarea
        id="revision-explanation"
        value={text}
        disabled={pending}
        onChange={(e) => handleTextChange(e.target.value)}
        aria-label={`Your revised explanation of ${topicTitle}`}
      />

      {!check.ok && text.length > 0 && <p className="error-message">{check.reason}</p>}

      <button type="button" className="btn-primary" onClick={handleSubmit} disabled={!canSubmit}>
        {pending && <span className="explain-spinner" aria-hidden="true" />}
        {pending ? "Submitting..." : "Submit revision"}
      </button>

      {errorMessage && (
        <div role="alert" className="explain-alert">
          {errorMessage}
        </div>
      )}
    </section>
  );
}