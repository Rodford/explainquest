"use client";

import { useRef, useState } from "react";
import { newRetryKey, retryEvaluationRequest, type RetryResult } from "@/lib/retry-client";
import EvaluationResult from "@/components/explain/EvaluationResult";
import type { Evaluation } from "@/lib/validation";

// Recovery control (EXQ-108). Shown for a failed/unevaluated attempt: it keeps the
// saved explanation visible and offers a Retry action that re-runs evaluation
// without losing the text. `retry` is injectable for tests and the demo.

type Props = {
  attemptId: string;
  explanation: string;
  topicTitle?: string;
  retry?: (attemptId: string, retryKey: string) => Promise<RetryResult>;
  getAccessToken?: () => string | undefined;
};

export default function RetryPanel({ attemptId, explanation, topicTitle, retry, getAccessToken }: Props) {
  const [pending, setPending] = useState(false);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number | null>(null);

  const retryKeyRef = useRef<string>("");
  function currentRetryKey() {
    if (!retryKeyRef.current) retryKeyRef.current = newRetryKey();
    return retryKeyRef.current;
  }

  const blocked = pending || cooldownSeconds !== null;

  async function handleRetry() {
    if (blocked) return; // guard against double submit and cooldown
    setPending(true);
    setErrorMessage(null);

    const doRetry =
      retry ?? ((id: string, key: string) => retryEvaluationRequest(id, key, fetch, getAccessToken?.()));

    const result = await doRetry(attemptId, currentRetryKey());
    setPending(false);

    if (result.ok) {
      setEvaluation(result.evaluation);
      retryKeyRef.current = "";
      return;
    }

    if (result.kind === "rateLimited" && typeof result.retryAfterSeconds === "number") {
      setCooldownSeconds(result.retryAfterSeconds); // respect the delay; keep the key
    } else {
      retryKeyRef.current = ""; // fresh key so they can try again
    }
    setErrorMessage(result.message);
  }

  if (evaluation) {
    return (
      <section className="panel">
        <p className="intro">Evaluation complete.</p>
        <EvaluationResult evaluation={evaluation} />
      </section>
    );
  }

  return (
    <section className="panel">
      <h1>{topicTitle ? `Retry: ${topicTitle}` : "Retry evaluation"}</h1>
      <p className="intro">
        Evaluation didn&apos;t finish last time. Your explanation is saved below, so you can retry
        without rewriting it.
      </p>

      <span className="explain-field-label">Your saved explanation</span>
      <p className="attempt-explanation">{explanation}</p>

      <button type="button" className="btn-primary" onClick={handleRetry} disabled={blocked}>
        {pending && <span className="explain-spinner" aria-hidden="true" />}
        {pending ? "Retrying..." : "Retry evaluation"}
      </button>

      {cooldownSeconds !== null && (
        <p className="muted" aria-live="polite">
          You can try again in about {cooldownSeconds} seconds.
        </p>
      )}

      {errorMessage && (
        <div role="alert" className="explain-alert">
          {errorMessage}
        </div>
      )}
    </section>
  );
}