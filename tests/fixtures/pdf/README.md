# EXQ-40 extraction fixtures

These original synthetic PDFs contain no student data and require no network or AI.
Use these fixtures as the integration and automated-test baseline for EXQ-40.

| File | Expected heading and bullet-item text, in order |
| --- | --- |
| single-page.pdf | Loop Study Guide; Check the condition; Run the loop body; Update the counter |
| multi-page.pdf | Page 1: Variables; Store a value; Update a value. Page 2: Loops; Check the condition; Stop when false |
| image-only.pdf | A raster rectangle with no text layer; NO_EXTRACTABLE_TEXT |
| malformed.pdf | Deliberately invalid PDF structure; EXTRACTION_FAILED |

Hyphen bullets are deliberate; visual bullet styling is not part of the contract.
The tests use the real parser and committed binary fixtures, not mocked extraction.
