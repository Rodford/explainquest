import { authenticate } from "@/lib/supabase.server";
import { errorResponse, HttpError } from "@/lib/http";
import { extractPdfText } from "@/lib/pdf-extraction.server";

// The PDF extractor is server-only (Node), so this route must run on the Node.js
// runtime, never Edge.
export const runtime = "nodejs";

// Upload cap. Keep in sync with MAX_PDF_BYTES in src/lib/pdf-import-client.ts,
// which checks the same limit in the browser before uploading.
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    // Authenticated action; validation happens before any parsing work.
    await authenticate(request);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError(400, "Upload a PDF file as multipart form data.");
    }

    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new HttpError(400, "No PDF file was uploaded.");
    }

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      throw new HttpError(415, "Only PDF files are supported.");
    }
    if (file.size === 0) {
      throw new HttpError(400, "The uploaded PDF is empty.");
    }
    if (file.size > MAX_PDF_BYTES) {
      throw new HttpError(413, "That PDF is too large. Upload a file under 10 MB.");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractPdfText(bytes);

    if (result.ok) {
      return Response.json({ text: result.text }, { headers: { "Cache-Control": "no-store" } });
    }

    // Both failures are client-fixable (wrong or damaged file), so 422; the code
    // lets the client tell "no text" apart from "couldn't read it".
    return Response.json(
      { error: result.message, code: result.code },
      { status: 422, headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return errorResponse(e);
  }
}