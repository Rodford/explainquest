"use client";

import { useEffect, useState } from "react";
import { getNotes, saveNotes } from "@/lib/notes-store";
import { MAX_NOTES_LENGTH } from "@/lib/notes-contract";
import { renderMarkdown } from "@/lib/markdown";
import { useToast } from "@/components/toast/ToastProvider";

type Mode = "write" | "preview";

export default function TopicNotesEditor({ topicId }: { topicId: string }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saved, setSaved] = useState("");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [mode, setMode] = useState<Mode>("write");
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setSaveError("");
    getNotes(topicId).then((result) => {
      if (!active) return;
      if (result.ok) {
        setSaved(result.notes.content);
        setDraft(result.notes.content);
      } else {
        setLoadError(result.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [topicId]);

  const dirty = draft !== saved;
  const overLimit = draft.length > MAX_NOTES_LENGTH;

  async function handleSave() {
    setSaving(true);
    setSaveError("");
    const result = await saveNotes(topicId, draft);
    setSaving(false);
    if (result.ok) {
      setSaved(result.notes.content);
      toast({ message: "Reference notes saved", variant: "success" });
    } else {
      setSaveError(result.error);
    }
  }

  function handleCancel() {
    setDraft(saved);
    setSaveError("");
  }

  if (loading) {
    return (
      <div className="container">
        <p className="muted">Loading notes...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container">
        <section className="panel">
          <p className="error-message">{loadError}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="container notes-editor">
      <h1>Reference Notes</h1>
      <p className="muted">
        These are the notes the AI checks explanations against. Markdown is supported.
      </p>

      <section className="panel">
        <div className="notes-tabs">
          <button
            type="button"
            className={mode === "write" ? "active" : ""}
            onClick={() => setMode("write")}
          >
            Write
          </button>
          <button
            type="button"
            className={mode === "preview" ? "active" : ""}
            onClick={() => setMode("preview")}
          >
            Preview
          </button>
        </div>

        {mode === "write" ? (
          <textarea
            suppressHydrationWarning
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Reference notes"
            className="notes-textarea"
          />
        ) : (
          <div className="notes-preview">{renderMarkdown(draft)}</div>
        )}

        <div className={`notes-count${overLimit ? " over" : ""}`}>
          {draft.length.toLocaleString()} / {MAX_NOTES_LENGTH.toLocaleString()} characters
        </div>

        {overLimit && (
          <p className="error-message">
            Notes are over the {MAX_NOTES_LENGTH.toLocaleString()} character limit.
          </p>
        )}
        {saveError && <p className="error-message">{saveError}</p>}

        <div className="notes-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={handleSave}
            disabled={saving || !dirty || overLimit}
          >
            {saving ? "Saving..." : "Save notes"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleCancel}
            disabled={saving || !dirty}
          >
            Cancel
          </button>
          {!dirty && !saving && <span className="notes-saved">Saved</span>}
        </div>
      </section>
    </div>
  );
}