"use client";

import { useRef, useState } from "react";
import { checkPdfFile, extractPdfFromFile, type ExtractResult } from "@/lib/pdf-import-client";
import { MAX_NOTES_LENGTH } from "@/lib/notes-contract";
import type { SaveResult } from "@/lib/notes-contract";
import { saveNotes } from "@/lib/notes-store";
import { useToast } from "@/components/toast/ToastProvider";

type Props = {
  topicId: string;
  // Injectable for the demo page and tests. Default to the real upload + save.
  extract?: (file: File) => Promise<ExtractResult>;
  save?: (content: string) => Promise<SaveResult>;
  getAccessToken?: () => string | undefined;
  onSaved?: (content: string) => void;
};

type Phase = "idle" | "extracting" | "preview" | "saving";

export default function PdfImport({ topicId, extract, save, getAccessToken, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const runExtract = extract ?? ((file: File) => extractPdfFromFile(file, fetch, getAccessToken?.()));
  const runSave = save ?? ((content: string) => saveNotes(topicId, content));

  const overLimit = preview.length > MAX_NOTES_LENGTH;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    // Validate in the browser before uploading anything.
    const check = checkPdfFile(file);
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    setFileName(file.name);
    setPhase("extracting");
    const result = await runExtract(file);
    // Reset the input so the same file can be chosen again next time.
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (result.ok) {
      setPreview(result.text);
      setPhase("preview");
    } else {
      // Extraction failed: show the message, go back to idle, notes untouched.
      setError(result.message);
      setPhase("idle");
    }
  }

  async function handleSave() {
    if (overLimit || phase === "saving" || preview.trim().length === 0) return;
    setPhase("saving");
    setError(null);
    const result = await runSave(preview);
    if (result.ok) {
      toast({ message: "Reference notes updated from PDF", variant: "success" });
      onSaved?.(result.notes.content);
      setPreview("");
      setFileName("");
      setPhase("idle");
    } else {
      setError(result.error);
      setPhase("preview");
    }
  }

  function handleCancel() {
    // Cancel discards the preview; existing notes were never touched.
    setPreview("");
    setFileName("");
    setError(null);
    setPhase("idle");
  }

  return (
    <div className="pdf-import">
      <h2>Import from PDF</h2>
      <p className="muted">
        Upload a text-based PDF to pull its text into a preview. Nothing is saved to
        your reference notes until you confirm.
      </p>

      {(phase === "idle" || phase === "extracting") && (
        <div className="pdf-dropzone">
          <label className="btn-primary pdf-choose">
            {phase === "extracting" ? "Extracting..." : "Choose a PDF"}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              disabled={phase === "extracting"}
              onChange={(e) => handleFile(e.target.files?.[0])}
              aria-label="Choose a PDF to import"
            />
          </label>
          {phase === "extracting" && fileName && <span className="muted pdf-filename">{fileName}</span>}
        </div>
      )}

      {error && (
        <div role="alert" className="explain-alert">
          {error}
        </div>
      )}

      {(phase === "preview" || phase === "saving") && (
        <div className="pdf-preview">
          <div className="explain-field-row">
            <label htmlFor="pdf-preview-text">Review the extracted text</label>
            <span className={`explain-count${overLimit ? " over" : ""}`} aria-live="polite">
              {preview.length.toLocaleString()} / {MAX_NOTES_LENGTH.toLocaleString()} characters
            </span>
          </div>
          <textarea
            id="pdf-preview-text"
            value={preview}
            disabled={phase === "saving"}
            onChange={(e) => setPreview(e.target.value)}
            aria-label="Extracted PDF text"
          />
          {overLimit && (
            <p className="error-message">
              The extracted text is over the {MAX_NOTES_LENGTH.toLocaleString()} character limit. Trim it before saving.
            </p>
          )}
          <div className="pdf-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={handleSave}
              disabled={overLimit || phase === "saving" || preview.trim().length === 0}
            >
              {phase === "saving" ? "Saving..." : "Save to reference notes"}
            </button>
            <button type="button" className="btn-secondary" onClick={handleCancel} disabled={phase === "saving"}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}