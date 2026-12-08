import { describe, it, expect, vi } from "vitest";
import { checkPdfFile, extractPdfFromFile, MAX_PDF_BYTES } from "../src/lib/pdf-import-client";

function pdfFile(name = "notes.pdf", type = "application/pdf", size = 1000) {
  return new File([new Uint8Array(size)], name, { type });
}

function jsonFetch(status: number, payload: unknown) {
  return vi.fn(
    async () => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } })
  ) as unknown as typeof fetch;
}

describe("checkPdfFile", () => {
  it("accepts a normal PDF", () => {
    expect(checkPdfFile(pdfFile()).ok).toBe(true);
  });
  it("accepts by .pdf extension even if the type is missing", () => {
    expect(checkPdfFile(pdfFile("notes.pdf", "")).ok).toBe(true);
  });
  it("rejects a non-PDF", () => {
    expect(checkPdfFile(pdfFile("notes.txt", "text/plain")).ok).toBe(false);
  });
  it("rejects an empty file", () => {
    expect(checkPdfFile(pdfFile("notes.pdf", "application/pdf", 0)).ok).toBe(false);
  });
  it("rejects a file over the size cap", () => {
    const big = pdfFile();
    Object.defineProperty(big, "size", { value: MAX_PDF_BYTES + 1 });
    expect(checkPdfFile(big).ok).toBe(false);
  });
});

describe("extractPdfFromFile response mapping", () => {
  it("returns the text on success", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(200, { text: "Loop guide" }));
    expect(res).toEqual({ ok: true, text: "Loop guide" });
  });
  it("maps 422 NO_EXTRACTABLE_TEXT to noText", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(422, { error: "No text", code: "NO_EXTRACTABLE_TEXT" }));
    expect(res).toMatchObject({ ok: false, kind: "noText" });
  });
  it("maps 422 EXTRACTION_FAILED to failed", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(422, { error: "Bad pdf", code: "EXTRACTION_FAILED" }));
    expect(res).toMatchObject({ ok: false, kind: "failed" });
  });
  it("maps 415 to invalidFile", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(415, { error: "Only PDF" }));
    expect(res).toMatchObject({ ok: false, kind: "invalidFile" });
  });
  it("maps 413 to tooLarge", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(413, { error: "Too big" }));
    expect(res).toMatchObject({ ok: false, kind: "tooLarge" });
  });
  it("maps 401 to unauthorized", async () => {
    const res = await extractPdfFromFile(pdfFile(), jsonFetch(401, { error: "Sign in" }));
    expect(res).toMatchObject({ ok: false, kind: "unauthorized" });
  });
  it("rejects a bad file before any upload", async () => {
    const f = jsonFetch(200, { text: "x" });
    const res = await extractPdfFromFile(pdfFile("a.txt", "text/plain"), f);
    expect(res).toMatchObject({ ok: false, kind: "invalidFile" });
    expect(f).not.toHaveBeenCalled();
  });
  it("maps a thrown fetch to network", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const res = await extractPdfFromFile(pdfFile(), failing);
    expect(res).toMatchObject({ ok: false, kind: "network" });
  });
  it("posts to the pdf route with POST", async () => {
    const f = jsonFetch(200, { text: "ok" });
    await extractPdfFromFile(pdfFile(), f);
    expect(f).toHaveBeenCalledWith("/api/materials/pdf", expect.objectContaining({ method: "POST" }));
  });
});