"use client";

import { useState } from "react";
import { countWords } from "@/lib/word-count";
import { useToast } from "@/components/toast/ToastProvider";

const MIN_WORDS = 20;
const MAX_WORDS = 1000;

type Props = {
  topicTitle: string;
  referenceNotes: string;
};

export default function ExplanationWorkspace({ topicTitle, referenceNotes }: Props) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const { toast } = useToast();

  const wordCount = countWords(text);
  const charCount = text.length;

  // The submit is only allowed when the explanation is inside the word range.
  const tooShort = wordCount < MIN_WORDS;
  const tooLong = wordCount > MAX_WORDS;
  const isValid = !tooShort && !tooLong;

  async function handleSubmit() {
    if (!isValid || submitting) return;
    setSubmitting(true);
    // Stand-in for the real AI evaluation call (Aric's EXQ-83) so the submit
    // flow and spinner work before the backend is ready. Swap this delay for
    // the real server action later.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setSubmitting(false);
    toast({ message: "Explanation submitted for feedback", variant: "success" });
    setText("");
  }

  // Pick the color and message for the live word-count readout.
  let countClass = "text-green-700";
  let helper = "Looks good";
  if (tooShort) {
    countClass = "text-amber-600";
    helper = `Need at least ${MIN_WORDS} words`;
  } else if (tooLong) {
    countClass = "text-red-600";
    helper = `Over the ${MAX_WORDS} word limit`;
  }

  return (
    <div className="relative mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold text-[#252B45]">Explain: {topicTitle}</h1>
      <p className="mt-1 text-sm text-gray-500">
        Explain this topic in your own words. Aim for a clear, complete explanation.
      </p>

      <div className="mt-4 flex items-center justify-between">
        <span className={`text-sm font-medium ${countClass}`} aria-live="polite">
          {wordCount} / {MAX_WORDS} words · {helper}
        </span>
        <button
          type="button"
          onClick={() => setNotesOpen((open) => !open)}
          className="text-sm font-medium text-[#7040E8] hover:underline"
        >
          {notesOpen ? "Hide reference notes" : "Peek at reference notes"}
        </button>
      </div>

      <textarea
        suppressHydrationWarning
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`Your explanation of ${topicTitle}`}
        placeholder="Start typing your explanation..."
        className="mt-2 h-64 w-full resize-none rounded-lg border border-gray-300 p-3 text-[#252B45] focus:border-[#7040E8] focus:outline-none focus:ring-2 focus:ring-[#7040E8]/30"
      />

      <div className="mt-1 text-right text-xs text-gray-400">{charCount} characters</div>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!isValid || submitting}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        )}
        {submitting ? "Evaluating..." : "Submit for feedback"}
      </button>

      {/* Reference notes peek drawer. Slides over from the right when open. */}
      {notesOpen && (
        <aside className="absolute right-0 top-0 h-full w-72 overflow-y-auto border-l border-gray-200 bg-gray-50 p-4 shadow-lg">
          <h2 className="text-sm font-semibold text-[#252B45]">Reference notes</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
            {referenceNotes || "No reference notes for this topic yet."}
          </p>
        </aside>
      )}
    </div>
  );
}