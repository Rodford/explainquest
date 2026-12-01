"use client";

import { useState } from "react";
import { renderMarkdown } from "@/lib/markdown";
import { useToast } from "@/components/toast/ToastProvider";

// Seed text so the preview shows something right away and the demo looks real.
const SAMPLE =
  "# Loops\n\n" +
  "A **loop** runs a block of code more than once.\n\n" +
  "Common kinds:\n" +
  "- `for` loop: when you know how many times\n" +
  "- `while` loop: when you loop until a condition is false\n\n" +
  "```\n" +
  "for (let i = 0; i < 3; i++) {\n" +
  "  console.log(i);\n" +
  "}\n" +
  "```";

type Mode = "write" | "preview";

export default function MarkdownEditor() {
  const [text, setText] = useState(SAMPLE);
  const [mode, setMode] = useState<Mode>("write");
  const [saved, setSaved] = useState(false);
  const { toast } = useToast();

  function handleChange(value: string) {
    setText(value);
    setSaved(false); // editing means there are unsaved changes again
  }

  function handleSave() {
    // No backend yet (EXQ-86), so this just confirms the save in the UI.
    // Swap in the real server action when topic CRUD lands.
    setSaved(true);
    toast({ message: "Reference notes saved", variant: "success" });
  }

  const tabClass = (active: boolean) =>
    `px-3 py-1.5 text-sm font-medium rounded-t-lg ${
      active
        ? "bg-white border border-b-0 border-gray-300 text-[#252B45]"
        : "text-gray-500 hover:text-[#252B45]"
    }`;

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold text-[#252B45]">Reference Notes</h1>
      <p className="mt-1 text-sm text-gray-500">
        Write the notes the AI checks explanations against. Markdown is supported.
      </p>

      <div className="mt-4 flex items-center gap-1 border-b border-gray-300">
        <button type="button" className={tabClass(mode === "write")} onClick={() => setMode("write")}>
          Write
        </button>
        <button type="button" className={tabClass(mode === "preview")} onClick={() => setMode("preview")}>
          Preview
        </button>
      </div>

      {mode === "write" ? (
        <textarea
          suppressHydrationWarning
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          aria-label="Markdown reference notes"
          className="h-72 w-full rounded-b-lg border border-gray-300 p-3 font-mono text-sm text-[#252B45] focus:border-[#7040E8] focus:outline-none focus:ring-2 focus:ring-[#7040E8]/30"
        />
      ) : (
        <div className="min-h-72 rounded-b-lg border border-gray-300 p-4">
          {renderMarkdown(text)}
        </div>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          className="rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
        >
          Save notes
        </button>
        {saved && <span className="text-sm font-medium text-green-700">Saved ✓</span>}
      </div>
    </div>
  );
}