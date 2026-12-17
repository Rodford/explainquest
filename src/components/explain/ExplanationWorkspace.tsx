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
import EvaluationResult from "@/components/explain/EvaluationResult";
import type { Evaluation } from "@/lib/validation";
import { useToast } from "@/components/toast/ToastProvider";

type Props = {
  topicId: string;
  topicTitle: string;
  referenceNotes: string;
  completed?: boolean;
  submit?: (body: SubmissionBody) => Promise<SubmitResult>;
  getAccessToken?: () => string | undefined;
};

export default function ExplanationWorkspace({
  topicId,
  topicTitle,
  referenceNotes,
  completed = false,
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

  const requestKeyRef = useRef<string>("");
  function currentRequestKey() {
    if (!requestKeyRef.current) requestKeyRef.current = newRequestKey();
    return requestKeyRef.current;
  }

  const trimmedLength = text.trim().length;
  const check = checkExplanation(text);
  const canSubmit = check.ok && !pending && !completed;
  const overLimit = trimmedLength > MAX_EXPLANATION_CHARS;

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
    if (!canSubmit) return;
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

        <span className="explain-field-label">Difficulty</span>
        <div className="explain-difficulty" role="radiogroup" aria-label="Difficulty">
          {(["beginner", "intermediate"] as const).map((level) => (
            <label key={level}>
              <input
                type="radio"
                name="difficulty"
                value={level}
                checked={difficulty === level}
                disabled={pending || completed}
                onChange={() => handleDifficultyChange(level)}
              />
              {level === "beginner" ? "Beginner" : "Intermediate"}
            </label>
          ))}
        </div>

        <div className="explain-field-row">
          <label htmlFor="explanation">Your explanation</label>
          <span className={`explain-count${overLimit ? " over" : ""}`} aria-live="polite">
            {trimmedLength.toLocaleString()} / {MAX_EXPLANATION_CHARS.toLocaleString()} characters
            {overLimit ? " (over limit)" : ""}
          </span>
        </div>

        <textarea
          id="explanation"
          suppressHydrationWarning
          value={text}
          disabled={pending || completed}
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
          {completed ? "Quest completed" : pending ? "Evaluating..." : "Submit for feedback"}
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