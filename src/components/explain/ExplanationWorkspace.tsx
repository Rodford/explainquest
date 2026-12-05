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
  // new row. Editing the input or finishing a submission starts a fresh key,
  // because that is a new submission.
  const requestKeyRef = useRef<string>("");
  function currentRequestKey() {
    if (!requestKeyRef.current) requestKeyRef.current = newRequestKey();
    return requestKeyRef.current;
  }

  const trimmedLength = text.trim().length;
  const check = checkExplanation(text);
  const canSubmit = check.ok && !pending;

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
      // The next submission is a new attempt, so mint a fresh key next time.
      requestKeyRef.current = "";
      toast({ message: "Explanation evaluated", variant: "success" });
      return;
    }

    // Every failure keeps the draft and restores the controls so the student can
    // read the message and try again. The key is left in place so an unedited
    // retry hits the same saved attempt.
    setErrorMessage(result.message);
  }

  const overLimit = trimmedLength > MAX_EXPLANATION_CHARS;
  let countClass = "text-gray-500";
  if (overLimit) countClass = "text-red-600";
  else if (trimmedLength > 0) countClass = "text-green-700";

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold text-[#252B45]">Explain: {topicTitle}</h1>
      <p className="mt-1 text-sm text-gray-500">
        Explain this topic in your own words. You&apos;ll get feedback on what you
        covered well and what to strengthen.
      </p>

      {/* Reference notes to look at while writing (EXQ-13 notes context). */}
      <section className="mt-4 rounded-lg border border-gray-200 bg-gray-50">
        <button
          type="button"
          onClick={() => setNotesOpen((open) => !open)}
          aria-expanded={notesOpen}
          className="flex w-full items-center justify-between px-4 py-2 text-sm font-semibold text-[#252B45]"
        >
          Reference notes
          <span className="text-[#7040E8]">{notesOpen ? "Hide" : "Show"}</span>
        </button>
        {notesOpen && (
          <p className="whitespace-pre-wrap px-4 pb-3 text-sm text-gray-600">
            {referenceNotes || "No reference notes for this topic yet."}
          </p>
        )}
      </section>

      {/* Difficulty choice (criteria 1). Disabled while a submission is pending. */}
      <fieldset className="mt-4" disabled={pending}>
        <legend className="text-sm font-medium text-[#252B45]">Difficulty</legend>
        <div className="mt-1 flex gap-4">
          {(["beginner", "intermediate"] as const).map((level) => (
            <label key={level} className="flex items-center gap-2 text-sm text-[#252B45]">
              <input
                type="radio"
                name="difficulty"
                value={level}
                checked={difficulty === level}
                onChange={() => handleDifficultyChange(level)}
              />
              {level === "beginner" ? "Beginner" : "Intermediate"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex items-center justify-between">
        <label htmlFor="explanation" className="text-sm font-medium text-[#252B45]">
          Your explanation
        </label>
        <span className={`text-sm font-medium ${countClass}`} aria-live="polite">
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
        className="mt-2 h-64 w-full resize-none rounded-lg border border-gray-300 p-3 text-[#252B45] focus:border-[#7040E8] focus:outline-none focus:ring-2 focus:ring-[#7040E8]/30 disabled:bg-gray-50"
      />

      {!check.ok && text.length > 0 && (
        <p className="mt-1 text-sm text-red-600">{check.reason}</p>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!canSubmit}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        )}
        {pending ? "Evaluating..." : "Submit for feedback"}
      </button>

      {errorMessage && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {evaluation && <EvaluationResult evaluation={evaluation} />}
    </div>
  );
}

function EvaluationResult({ evaluation }: { evaluation: Evaluation }) {
  return (
    <section aria-label="Evaluation feedback" className="mt-6 space-y-4">
      {evaluation.needsMoreContext ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-800">More context needed</h2>
          <p className="mt-1 text-sm text-amber-700">
            Add more reference notes for this topic, then submit again.
          </p>
          <p className="mt-2 text-sm text-amber-700">{evaluation.followUpQuestion}</p>
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-[#252B45]">Coverage signal</h2>
          <p className="mt-1 text-2xl font-semibold text-[#7040E8]">
            {evaluation.matchScore}
            <span className="text-base font-normal text-gray-400"> / 100</span>
          </p>
          <p className="mt-1 text-xs text-gray-500">
            How much of the reference notes your explanation covered. This is a
            coverage signal, not an academic grade.
          </p>
        </div>
      )}

      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-[#252B45]">Summary</h2>
        <p className="mt-1 text-sm text-gray-600">{evaluation.summary}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <h2 className="text-sm font-semibold text-green-800">Strengths</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-green-700">
            {evaluation.strengths.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
          <h2 className="text-sm font-semibold text-orange-800">Gaps</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-orange-700">
            {evaluation.gaps.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {!evaluation.needsMoreContext && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-[#252B45]">Try next</h2>
          <p className="mt-1 text-sm text-gray-600">{evaluation.followUpQuestion}</p>
        </div>
      )}
    </section>
  );
}