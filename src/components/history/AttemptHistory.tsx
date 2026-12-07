"use client";

import { useEffect, useRef, useState } from "react";
import EvaluationResult from "@/components/explain/EvaluationResult";
import {
  fetchAttemptDetail,
  fetchAttemptHistory,
  type AttemptDetail,
  type AttemptResult,
  type HistoryItem,
  type HistoryResult,
} from "@/lib/history-client";

type Props = {
  topicId: string;
  topicTitle: string;
  // Injectable loaders so the demo page and tests can drive the read paths
  // without a real backend. Omitted in production -> real /api/attempts reads.
  loadHistory?: (topicId: string) => Promise<HistoryResult>;
  loadAttempt?: (attemptId: string) => Promise<AttemptResult>;
  getAccessToken?: () => string | undefined;
};

type ListState = "loading" | "error" | "ready";
type DetailState = "idle" | "loading" | "error" | "ready";

function statusLabel(status: string) {
  if (status === "completed") return "Completed";
  if (status === "processing") return "Processing";
  if (status === "failed") return "Failed";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export default function AttemptHistory({
  topicId,
  topicTitle,
  loadHistory,
  loadAttempt,
  getAccessToken,
}: Props) {
  const [listState, setListState] = useState<ListState>("loading");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [listError, setListError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<DetailState>("idle");
  const [detail, setDetail] = useState<AttemptDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const detailReq = useRef(0);

  const runLoadHistory =
    loadHistory ?? ((id: string) => fetchAttemptHistory(id, fetch, getAccessToken?.()));
  const runLoadAttempt =
    loadAttempt ?? ((id: string) => fetchAttemptDetail(id, fetch, getAccessToken?.()));

  useEffect(() => {
    let active = true;
    setListState("loading");
    setListError("");
    setSelectedId(null);
    setDetail(null);
    setDetailState("idle");
    runLoadHistory(topicId).then((res) => {
      if (!active) return;
      if (res.ok) {
        setItems(res.items);
        setListState("ready");
      } else {
        setListError(res.message);
        setListState("error");
      }
    });
    return () => {
      active = false;
    };
    // runLoadHistory is stable in the demo and tests; topicId + reloadKey drive reloads.
  }, [topicId, reloadKey]);

  async function selectAttempt(id: string) {
    const reqId = ++detailReq.current;
    setSelectedId(id);
    setDetailState("loading");
    setDetail(null);
    setDetailError("");
    const res = await runLoadAttempt(id);
    if (detailReq.current !== reqId) return;
    if (res.ok) {
      setDetail(res.attempt);
      setDetailState("ready");
    } else {
      setDetailError(res.message);
      setDetailState("error");
    }
  }

  return (
    <div className="container">
      <h1>Attempt history</h1>
      <p className="muted">
        Review your past explanations for {topicTitle} and their saved feedback.
      </p>

      <div className="history-layout">
        <div>
          {listState === "loading" && <p className="muted">Loading history...</p>}

          {listState === "error" && (
            <div>
              <p className="error-message">{listError}</p>
              <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
                Retry
              </button>
            </div>
          )}

          {listState === "ready" && items.length === 0 && (
            <p className="history-empty">
              No attempts yet for this topic. Submit an explanation to get started.
            </p>
          )}

          {listState === "ready" && items.length > 0 && (
            <div className="history-list">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`history-item${selectedId === item.id ? " selected" : ""}`}
                  onClick={() => selectAttempt(item.id)}
                >
                  <span className="history-item-top">
                    <span className="history-item-title">{formatTime(item.createdAt)}</span>
                    <span className={`history-status ${item.status}`}>{statusLabel(item.status)}</span>
                  </span>
                  <span className="history-time">{item.difficulty} level</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          {selectedId === null && (
            <p className="history-detail-empty">Select an attempt to see its saved feedback.</p>
          )}

          {selectedId !== null && detailState === "loading" && <p className="muted">Loading attempt...</p>}

          {selectedId !== null && detailState === "error" && (
            <div>
              <p className="error-message">{detailError}</p>
              <button type="button" className="btn-secondary" onClick={() => selectAttempt(selectedId)}>
                Retry
              </button>
            </div>
          )}

          {detailState === "ready" && detail && (
            <>
              <section className="panel">
                <h2>Your explanation</h2>
                <div className="attempt-explanation">{detail.explanation}</div>
              </section>
              {detail.evaluation ? (
                <EvaluationResult evaluation={detail.evaluation} />
              ) : (
                <p className="muted">
                  This attempt doesn&apos;t have saved feedback
                  {detail.status === "failed" ? " (its evaluation failed)." : " yet."}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}