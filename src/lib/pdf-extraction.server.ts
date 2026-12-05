import 'server-only';
import { PDFParse } from 'pdf-parse';

export type PdfExtractionResult =
  | { ok: true; text: string }
  | { ok: false; code: 'NO_EXTRACTABLE_TEXT' | 'EXTRACTION_FAILED'; message: string };

/** Node.js only. Extracts a text layer; never saves notes or performs OCR.
 * The upload API owns size/type validation and HTTP response mapping.
 */
export async function extractPdfText(bytes: Uint8Array): Promise<PdfExtractionResult> {
  let parser: PDFParse | undefined;
  try {
    // PDF.js can transfer its input buffer. Keep the caller's bytes intact.
    parser = new PDFParse({ data: new Uint8Array(bytes), verbosity: 0 });
    const result = await parser.getText();
    // Page text avoids synthetic page-number markers in result.text.
    const text = result.pages
      .map(page => page.text.replace(/\r\n?/g, '\n').trim())
      .filter(Boolean)
      .join('\n\n');
    if (!text) {
      return {
        ok: false,
        code: 'NO_EXTRACTABLE_TEXT',
        message: 'This PDF has no extractable text. Choose a text-based PDF or paste your notes.',
      };
    }
    return { ok: true, text };
  } catch {
    return {
      ok: false,
      code: 'EXTRACTION_FAILED',
      message: 'This PDF could not be read. Choose an undamaged, unencrypted text-based PDF.',
    };
  } finally {
    // Cleanup errors must not turn a handled extraction result into a rejection.
    await parser?.destroy().catch(() => undefined);
  }
}
