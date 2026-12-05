# EXQ-40: PDF Text Extraction — Team Handoff

**Owner:** Rodney Ford
**Status:** Extraction implementation and local verification complete; ready for code review.
**Delivery:** Changes are local and have not been committed or pushed.

## What is ready

The server can extract plain text from PDF bytes for the reference-notes import workflow. Single-page and multipage text PDFs return nonempty text. PDFs without a readable text layer return a clear unsupported result, and malformed input returns a handled error.

Use this implementation and the contract below when connecting the remaining import features. The next work is API, preview, and save integration.

## Files included

| File | Purpose |
| --- | --- |
| `src/lib/pdf-extraction.server.ts` | Extraction function and exported result type |
| `tests/pdf-extraction.test.ts` | Five automated extraction tests |
| `tests/fixtures/pdf/` | Four PDF fixtures and their expected results |
| `package.json` and `package-lock.json` | Pinned `pdf-parse` 2.4.5 dependency |
| `docs/EXQ-40-PDF-EXTRACTION.md` | This handoff and verification instructions |

## Function contract

Import `extractPdfText` from `src/lib/pdf-extraction.server.ts` in server code. It accepts a `Uint8Array`; a Node.js `Buffer` is also accepted.

```ts
extractPdfText(bytes: Uint8Array): Promise<PdfExtractionResult>
```

| Result | Meaning | Integration behavior |
| --- | --- | --- |
| `{ ok: true, text: string }` | Nonempty text was extracted | Populate the editable preview |
| `{ ok: false, code: 'NO_EXTRACTABLE_TEXT', message: string }` | No usable text layer was found | Show the message and allow another file or pasted notes |
| `{ ok: false, code: 'EXTRACTION_FAILED', message: string }` | The parser could not read the PDF | Show the message and allow another file |

Use `ok` to distinguish success from failure and `code` for error handling. The function does not select HTTP status codes; the API owns that mapping.

Pages are returned in document order, separated by blank lines. Heading and bullet-item text is preserved in the included fixtures. The function copies the input bytes so parsing does not detach the caller's buffer, and releases parser resources after processing.

## Dustin: connect the upload and preview workflow

1. Install the updated dependencies after receiving the changes.
2. Validate the uploaded file's type and size in the API task before passing bytes to the extractor.
3. Call `extractPdfText` from a Node.js server route. Keep this server-only module out of client components and Edge routes.
4. On success, return the extracted text to the editable preview. Extraction must not save or replace the student's notes.
5. On failure, show the returned message and allow the student to choose another file or enter notes manually. Preserve existing notes.
6. Save only after the student explicitly confirms the reviewed text. Cancel must leave existing notes unchanged.
7. Apply the existing 50,000-character notes limit in the preview/save workflow. Show an actionable validation message rather than silently truncating text.
8. Verify the integrated route in a production build and on Vercel, including PDF parser packaging and upload behavior.

The extraction function performs no database writes or AI calls. API validation, response codes, preview UI, and persistence belong to the separate integration tickets.

## Aric: use these fixtures for automated checks

Reuse the committed-file candidates under `tests/fixtures/pdf/` and the existing extraction test file. The fixtures are synthetic and contain no student data.

| Fixture | Expected result |
| --- | --- |
| `single-page.pdf` | Success: Loop Study Guide; Check the condition; Run the loop body; Update the counter, in that order |
| `multi-page.pdf` | Success: Variables; Store a value; Update a value; Loops; Check the condition; Stop when false, in that order |
| `image-only.pdf` | `NO_EXTRACTABLE_TEXT`; the file contains a raster image with no text layer |
| `malformed.pdf` | `EXTRACTION_FAILED`; invalid PDF structure is handled |

The existing tests also check empty input, preservation of the original bytes, and successful extraction after a malformed document. They use the real PDF parser; only the `server-only` import marker is mocked for Vitest.

For the separate API checks, verify upload validation, result-to-HTTP mapping, and preservation of existing notes when extraction fails. Keep those checks separate from the extraction unit tests.

## Run the checks

From the repository root, using a Node version supported by the project dependencies:

```powershell
npm ci
npx vitest run tests/pdf-extraction.test.ts tests/notes-store.test.ts
npm run typecheck
git diff --check
```

No database connection or AI credentials are needed for these focused tests.

### Local verification results

- **2 test files passed; 12 tests passed:** 5 extraction tests and 7 existing notes tests.
- TypeScript completed successfully.
- `git diff --check` passed.
- Verification used the existing local Node 24 runtime.

These results verify extraction and the existing notes tests. The upload endpoint, browser preview/save flow, and deployed PDF integration have not yet been exercised.

## Supported scope and remaining integration

This implementation reads text-based PDFs. It does not perform OCR, reconstruct visual layout, accept passwords, store PDFs, or save reference notes. Complex columns and unusual font encodings may not extract in the intended reading order, so the preview remains important.

Use the function, result codes, and fixtures in this document as the integration baseline. If an API or test requirement conflicts with them, identify the mismatch before changing the shared contract. Teammate integration and code review remain separate from the completed local extraction checks.

## Parser reference

[pdf-parse documentation](https://github.com/mehmet-kozan/pdf-parse) covers byte input, text extraction, and parser cleanup.
