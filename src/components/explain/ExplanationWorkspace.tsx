"use client";

import { useRef, useState } from "react";
import {
  MAX_EXPLANATION_CHARS,
  checkExplanation,
  newRequestKey,
  submitExplanationRequest,
  type Difficulty,
  type SubmissionBody,
  type SubmitResult,
} from "@/lib/submit-client";
import type { Evaluation } from "@/lib/validation";
import { useToast } from "@/components/toast/ToastProvider";

type Props = {
  topicId: string;
  topicTitle: string;
  referenceNotes: string;
  // Injectable so the demo page and tests can drive each response path without a
  // real backend. In production this is omitted and the component calls the real
  // /api/attempts route via submit-client.
  submit?: (body: SubmissionBody) => Promise<SubmitResult>;
  // Seam for real auth: returns the signed-in user's access token for the
  // Authorization header once browser login is wired. Unused by the mock.
  getAccessToken?: () => string | undefined;
};

export default function ExplanationWorkspace({
  topicId,
  topicTitle,
  referenceNotes,
  submit,
  getAccessToken,
}: Props) {
  const [text, setText] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [pending, setPending] = useState(false);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(true);
  const { toast } = useToast();

  // The request key makes a submission idempotent: an unedited retry reuses the
  // same key, so the server returns the existing attempt instead of inserting a
  // new row. Editing the input or finishing a submission starts a fresh key.
  const requestKeyRef = useRef<string>("");
  function currentRequestKey() {
    if (!requestKeyRef.current) requestKeyRef.current = newRequestKey();
    return requestKeyRef.current;
  }

  const trimmedLength = text.trim().length;
  const check = checkExplanation(text);
  const canSubmit = check.ok && !pending;
  const overLimit = trimmedLength > MAX_EXPLANATION_CHARS;

  // Any edit is a new submission: drop the shown result and mint a fresh key.
  function resetForNewSubmission() {
    requestKeyRef.current = "";
    if (evaluation) setEvaluation(null);
    if (errorMessage) setErrorMessage(null);
  }

  function handleTextChange(next: string) {
    setText(next);
    resetForNewSubmission();
  }

  function handleDifficultyChange(next: Difficulty) {
    setDifficulty(next);
    resetForNewSubmission();
  }

  async function handleSubmit() {
    if (!check.ok || pending) return;
    setPending(true);
    setErrorMessage(null);

    const body: SubmissionBody = {
      topicId,
      requestKey: currentRequestKey(),
      explanation: text.trim(),
      difficulty,
      priorAttemptId: null,
    };

    const doSubmit =
      submit ?? ((b: SubmissionBody) => submitExplanationRequest(b, fetch, getAccessToken?.()));

    const result = await doSubmit(body);
    setPending(false);

    if (result.ok) {
      setEvaluation(result.evaluation);
      requestKeyRef.current = "";
      toast({ message: "Explanation evaluated", variant: "success" });
      return;
    }

    // Every failure keeps the draft and restores the controls so the student can
    // read the message and try again.
    setErrorMessage(result.message);
  }

  return (
    <main className="container explain-workspace">
      <h1>Explain: {topicTitle}</h1>
      <p className="intro">
        Explain this topic in your own words. You&apos;ll get feedback on what you
        covered well and what to strengthen.
      </p>

      <section className="panel">
        {/* Reference notes to look at while writing (EXQ-13 notes context). */}
        <button
          type="button"
          className="explain-notes-toggle"
          aria-expanded={notesOpen}
          onClick={() => setNotesOpen((open) => !open)}
        >
          Reference notes <span>{notesOpen ? "Hide" : "Show"}</span>
        </button>
        {notesOpen && (
          <p className="explain-notes-body">
            {referenceNotes || "No reference notes for this topic yet."}
          </p>
        )}

        {/* Difficulty choice (criteria 1). */}
        <span className="explain-field-label">Difficulty</span>
        <div className="explain-difficulty" role="radiogroup" aria-label="Difficulty">
          {(["beginner", "intermediate"] as const).map((level) => (
            <label key={level}>
              <input
                type="radio"
                name="difficulty"
                value={level}
                checked={difficulty === level}
                disabled={pending}
                onChange={() => handleDifficultyChange(level)}
              />
              {level === "beginner" ? "Beginner" : "Intermediate"}
            </label>
          ))}
        </div>

        {/* Explanation editor with the shared-max character readout. */}
        <div className="explain-field-row">
          <label htmlFor="explanation">Your explanation</label>
          <span className={`explain-count${overLimit ? " over" : ""}`} aria-live="polite">
            {trimmedLength.toLocaleString()} / {MAX_EXPLANATION_CHARS.toLocaleString()} characters
          </span>
        </div>

        <textarea
          id="explanation"
          suppressHydrationWarning
          value={text}
          disabled={pending}
          onChange={(e) => handleTextChange(e.target.value)}
          aria-label={`Your explanation of ${topicTitle}`}
          placeholder="Start typing your explanation..."
        />

        {!check.ok && text.length > 0 && <p className="error-message">{check.reason}</p>}

        <button
          type="button"
          className="explain-submit"
          onClick={handleSubmit}
          disabled={!canSubmit}
        >
          {pending && <span className="explain-spinner" aria-hidden="true" />}
          {pending ? "Evaluating..." : "Submit for feedback"}
        </button>

        {errorMessage && (
          <div role="alert" className="explain-alert">
            {errorMessage}
          </div>
        )}
      </section>

      {evaluation && <EvaluationResult evaluation={evaluation} />}
    </main>
  );
}

function EvaluationResult({ evaluation }: { evaluation: Evaluation }) {
  return (
    <section className="panel explain-results">
      {evaluation.needsMoreContext ? (
        <>
          <div className="explain-score">Not Assessed</div>
          <div className="context-warning">
            <strong>More context needed.</strong> Add more reference notes for this
            topic, then submit again.
            <p>{evaluation.followUpQuestion}</p>
          </div>
        </>
      ) : (
        <>
          <h3>Coverage signal</h3>
          <div className="explain-score">{evaluation.matchScore}</div>
          <p className="explain-score-caption">
            Out of 100. A coverage signal, not an academic grade.
          </p>
        </>
      )}

      <h3>Summary</h3>
      <p>{evaluation.summary}</p>

      <h3 className="strength-heading">Strengths</h3>
      <ul>
        {evaluation.strengths.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h3 className="gap-heading">Gaps</h3>
      <ul>
        {evaluation.gaps.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      {!evaluation.needsMoreContext && (
        <>
          <h3>Try next</h3>
          <p>{evaluation.followUpQuestion}</p>
        </>
      )}
    </section>
  );
}