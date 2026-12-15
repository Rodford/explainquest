"use client";

import { useState } from "react";
import type { TopicDeletionPreview } from "@/lib/materials-client";

// Confirmation dialog for deleting a topic (EXQ-107). Shows the documented
// consequences from the preview and requires the student to type the exact title,
// which is also what the server checks (expectedTitle).
type Props = {
  preview: TopicDeletionPreview;
  busy: boolean;
  error: string | null;
  onConfirm: (expectedTitle: string) => void;
  onCancel: () => void;
};

export default function DeleteTopicDialog({ preview, busy, error, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === preview.title;

  return (
    <div className="modal-overlay">
      <div role="dialog" aria-modal="true" aria-label="Delete topic" className="modal">
        <h2>Delete &quot;{preview.title}&quot;?</h2>
        <p>This permanently deletes the topic and its study data:</p>
        <ul>
          <li>{preview.notes} reference note{preview.notes === 1 ? "" : "s"}</li>
          <li>{preview.attempts} attempt{preview.attempts === 1 ? "" : "s"} and {preview.evaluations} evaluation{preview.evaluations === 1 ? "" : "s"}</li>
          <li>{preview.openQuests} open quest{preview.openQuests === 1 ? "" : "s"} will be cancelled</li>
        </ul>
        <p className="muted">
          {preview.completedQuests} completed quest{preview.completedQuests === 1 ? "" : "s"} and {preview.retainedXp} XP are kept.
        </p>

        <label className="modal-label">
          Type the topic name to confirm
          <input
            className="modal-input"
            value={typed}
            disabled={busy}
            onChange={(e) => setTyped(e.target.value)}
            aria-label="Confirm topic name"
          />
        </label>

        {error && <p role="alert" className="error-message">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={() => onConfirm(typed.trim())} disabled={!matches || busy}>
            {busy ? "Deleting..." : "Delete topic"}
          </button>
        </div>
      </div>
    </div>
  );
}