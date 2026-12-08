// Client-side wiring for the PDF import (EXQ-40 integration). Validates the file
// in the browser, uploads it to /api/materials/pdf, and normalizes the response
// into one ExtractResult the UI can switch on. Kept out of the component so the
// logic is unit-testable without React.

// Keep in sync with MAX_PDF_BYTES in src/app/api/materials/pdf/route.ts.
export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export type FileCheck = { ok: true } | { ok: false; reason: string };

export function checkPdfFile(file: File): FileCheck {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return { ok: false, reason: "Choose a PDF file." };
  if (file.size === 0) return { ok: false, reason: "That PDF is empty." };
  if (file.size > MAX_PDF_BYTES) {
    return {
      ok: false,
      reason: `That PDF is too large. Choose a file under ${Math.round(MAX_PDF_BYTES / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true };
}

export type ExtractResult =
  | { ok: true; text: string }
  | {
      ok: false;
      kind: "invalidFile" | "tooLarge" | "noText" | "failed" | "unauthorized" | "network" | "unknown";
      message: string;
    };

export async function extractPdfFromFile(
  file: File,
  fetchImpl: typeof fetch = fetch,
  accessToken?: string
): Promise<ExtractResult> {
  const check = checkPdfFile(file);
  if (!check.ok) return { ok: false, kind: "invalidFile", message: check.reason };

  const form = new FormData();
  form.append("file", file);

  let response: Response;
  try {
    response = await fetchImpl("/api/materials/pdf", {
      method: "POST",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      body: form,
    });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }

  let data: { text?: string; error?: string; code?: string } | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.ok) {
    return { ok: true, text: typeof data?.text === "string" ? data.text : "" };
  }

  const message = typeof data?.error === "string" ? data.error : null;
  switch (response.status) {
    case 401:
      return { ok: false, kind: "unauthorized", message: message ?? "Sign in to import a PDF." };
    case 413:
      return { ok: false, kind: "tooLarge", message: message ?? "That PDF is too large." };
    case 415:
      return { ok: false, kind: "invalidFile", message: message ?? "Only PDF files are supported." };
    case 422:
      return {
        ok: false,
        kind: data?.code === "NO_EXTRACTABLE_TEXT" ? "noText" : "failed",
        message: message ?? "This PDF couldn't be read.",
      };
    default:
      return { ok: false, kind: "unknown", message: message ?? "Something went wrong importing the PDF." };
  }
}

// Canned extractions for the demo page and tests, before real auth is wired.
export type PdfScenario = "success" | "noText" | "failed";

export function makeMockExtract(scenario: PdfScenario, delayMs = 800): (file: File) => Promise<ExtractResult> {
  return async (file: File) => {
    const check = checkPdfFile(file);
    if (!check.ok) return { ok: false, kind: "invalidFile", message: check.reason };
    await new Promise((r) => setTimeout(r, delayMs));
    if (scenario === "noText") {
      return { ok: false, kind: "noText", message: "This PDF has no extractable text. Choose a text-based PDF or paste your notes." };
    }
    if (scenario === "failed") {
      return { ok: false, kind: "failed", message: "This PDF could not be read. Choose an undamaged, unencrypted text-based PDF." };
    }
    return {
      ok: true,
      text: "Loop Study Guide\n\nCheck the condition\n\nRun the loop body\n\nUpdate the counter",
    };
  };
}