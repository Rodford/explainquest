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
    return () => { active = false; };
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

  if (loading) return <div className="p-6 text-gray-500">Loading notes...</div>;

  if (loadError) {
    return (
      <div className="p-6">
        <p className="text-red-600">{loadError}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold text-[#252B45]">Reference Notes</h1>
      <p className="mt-1 text-sm text-gray-500">
        These are the notes the AI checks explanations against. Markdown is supported.
      </p>

      <div className="mt-4 flex items-center gap-2 border-b border-gray-300">
        <button type="button" onClick={() => setMode("write")}>Write</button>
        <button type="button" onClick={() => setMode("preview")}>Preview</button>
      </div>

      {mode === "write" ? (
        <textarea
          suppressHydrationWarning
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Reference notes"
          className="h-72 w-full rounded-b-lg border border-gray-300 p-3 font-mono text-sm"
        />
      ) : (
        <div className="min-h-72 rounded-b-lg border border-gray-300 p-4">
          {renderMarkdown(draft)}
        </div>
      )}

      <div className="mt-1 text-right text-xs text-gray-400">
        {draft.length.toLocaleString()} / {MAX_NOTES_LENGTH.toLocaleString()} characters
      </div>

      {overLimit && (
        <p className="mt-1 text-sm text-red-600">
          Notes are over the {MAX_NOTES_LENGTH.toLocaleString()} character limit.
        </p>
      )}
      {saveError && <p className="mt-1 text-sm text-red-600">{saveError}</p>}

      <div className="mt-4 flex items-center gap-3">
        <button type="button" onClick={handleSave} disabled={saving || !dirty || overLimit}>
          {saving ? "Saving..." : "Save notes"}
        </button>
        <button type="button" onClick={handleCancel} disabled={saving || !dirty}>
          Cancel
        </button>
        {!dirty && !saving && <span className="text-sm text-green-700">Saved</span>}
      </div>
    </div>
  );
}