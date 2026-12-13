"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchReviewQueue, queueReason, type ReviewQueueResult } from "@/lib/review-queue-client";
import type { ReviewQueueItem } from "@/lib/review-queue";

// Review queue screen (EXQ-110). Lists the authenticated student's eligible topics
// and offers Practice Now, which opens the topic in the explanation flow. load is
// injectable for the demo and tests; in production it reads the real route.

type Props = {
  load?: () => Promise<ReviewQueueResult>;
  getAccessToken?: () => string | undefined;
};

type State = "loading" | "error" | "ready";

export default function ReviewQueue({ load, getAccessToken }: Props) {
  const [state, setState] = useState<State>("loading");
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const runLoad = load ?? (() => fetchReviewQueue(fetch, getAccessToken?.()));

  useEffect(() => {
    let active = true;
    setState("loading");
    setError("");
    runLoad().then((res) => {
      if (!active) return;
      if (res.ok) {
        setItems(res.items);
        setState("ready");
      } else {
        setError(res.message);
        setState("error");
      }
    });
    return () => {
      active = false;
    };
    // reloadKey drives an explicit refresh; runLoad is stable in demo and tests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  return (
    <main className="container">
      <h1>Review queue</h1>
      <p className="muted">Topics worth practicing again, based on your recent results.</p>

      {state === "loading" && <p className="muted">Loading your review queue...</p>}

      {state === "error" && (
        <div>
          <p className="error-message">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {state === "ready" && items.length === 0 && (
        <p className="history-empty">
          Nothing to review right now. Nice work. Check back after your next few attempts.
        </p>
      )}

      {state === "ready" && items.length > 0 && (
        <div className="history-list">
          {items.map((item) => (
            <div key={item.topic_id} className="panel review-queue-item">
              <div>
                <h2>{item.topic_title}</h2>
                <p className="muted">{queueReason(item)}</p>
              </div>
              <Link className="btn-primary" href={`/explain?topic=${encodeURIComponent(item.topic_id)}`}>
                Practice now
              </Link>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}