import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { extractPdfText } from '../src/lib/pdf-extraction.server';

const fixture = (name: string) => readFile(new URL(`./fixtures/pdf/${name}`, import.meta.url));

describe('EXQ-40 real PDF text extraction', () => {
  it.each([
    ['single-page.pdf', ['Loop Study Guide', 'Check the condition', 'Run the loop body', 'Update the counter']],
    ['multi-page.pdf', ['Variables', 'Store a value', 'Update a value', 'Loops', 'Check the condition', 'Stop when false']],
  ])('preserves headings and bullet text in reading order: %s', async (name, expected) => {
    const bytes = await fixture(name);
    const original = Buffer.from(bytes);
    const result = await extractPdfText(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.code);
    expect(result.text.trim().length).toBeGreaterThan(0);
    let previous = -1;
    for (const item of expected) {
      const position = result.text.indexOf(item);
      expect(position).toBeGreaterThan(previous);
      previous = position;
    }
    expect(bytes).toEqual(original);
  });

  it('returns unsupported/no text for a real image-only PDF', async () => {
    expect(await extractPdfText(await fixture('image-only.pdf'))).toMatchObject({
      ok: false, code: 'NO_EXTRACTABLE_TEXT',
    });
  });

  it('handles malformed PDF bytes and can still process the next document', async () => {
    expect(await extractPdfText(await fixture('malformed.pdf'))).toMatchObject({
      ok: false, code: 'EXTRACTION_FAILED',
    });
    expect((await extractPdfText(await fixture('single-page.pdf'))).ok).toBe(true);
  });

  it('handles empty input without rejecting', async () => {
    expect(await extractPdfText(new Uint8Array())).toMatchObject({
      ok: false, code: 'EXTRACTION_FAILED',
    });
  });
});
