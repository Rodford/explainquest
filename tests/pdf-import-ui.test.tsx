// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import PdfImport from "../src/components/notes/PdfImport";
import { ToastProvider } from "../src/components/toast/ToastProvider";
import type { ExtractResult } from "../src/lib/pdf-import-client";
import type { SaveResult } from "../src/lib/notes-contract";

afterEach(cleanup);

function renderImport(extract: (file: File) => Promise<ExtractResult>, save?: (content: string) => Promise<SaveResult>) {
  const saveFn = save ?? vi.fn(async (content: string) => ({ ok: true, notes: { topicId: "t1", content } }) as SaveResult);
  render(
    <ToastProvider>
      <PdfImport topicId="t1" extract={extract} save={saveFn} />
    </ToastProvider>
  );
  return { save: saveFn };
}

const pdf = (name = "notes.pdf") => new File([new Uint8Array(1000)], name, { type: "application/pdf" });

function choose(file: File) {
  const input = screen.getByLabelText("Choose a PDF to import") as HTMLInputElement;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);
}

describe("PdfImport", () => {
  it("shows an editable preview on successful extraction", async () => {
    const extract = vi.fn(async () => ({ ok: true, text: "Loop Study Guide" }) as ExtractResult);
    renderImport(extract);
    choose(pdf());
    const textarea = (await screen.findByLabelText("Extracted PDF text")) as HTMLTextAreaElement;
    expect(textarea.value).toBe("Loop Study Guide");
  });

  it("rejects a non-PDF without extracting", async () => {
    const extract = vi.fn();
    renderImport(extract as unknown as (file: File) => Promise<ExtractResult>);
    choose(new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/pdf/i);
    expect(extract).not.toHaveBeenCalled();
  });

  it("saves the reviewed text only when confirmed", async () => {
    const extract = vi.fn(async () => ({ ok: true, text: "Original text" }) as ExtractResult);
    const { save } = renderImport(extract);
    choose(pdf());
    const textarea = (await screen.findByLabelText("Extracted PDF text")) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Edited text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save to reference notes" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("Edited text"));
  });

  it("does not save when cancelled", async () => {
    const extract = vi.fn(async () => ({ ok: true, text: "Some text" }) as ExtractResult);
    const { save } = renderImport(extract);
    choose(pdf());
    await screen.findByLabelText("Extracted PDF text");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Extracted PDF text")).toBeNull();
  });

  it("shows the error and no preview when extraction fails", async () => {
    const extract = vi.fn(async () => ({ ok: false, kind: "noText", message: "This PDF has no extractable text." }) as ExtractResult);
    const { save } = renderImport(extract);
    choose(pdf());
    expect(await screen.findByRole("alert")).toHaveTextContent("no extractable text");
    expect(screen.queryByLabelText("Extracted PDF text")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});