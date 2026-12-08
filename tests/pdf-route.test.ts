import { readFile } from "node:fs/promises";
import { describe, it, expect, vi } from "vitest";
import { HttpError } from "../src/lib/http";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase.server", () => ({
  authenticate: vi.fn(async () => ({ userId: "user-1", client: {} })),
}));

import { POST } from "../src/app/api/materials/pdf/route";

const fixture = (name: string) => readFile(new URL(`./fixtures/pdf/${name}`, import.meta.url));

async function fileFrom(name: string, type = "application/pdf") {
  return new File([await fixture(name)], name, { type });
}

function pdfRequest(file: File) {
  const form = new FormData();
  form.append("file", file);
  return new Request("http://localhost/api/materials/pdf", { method: "POST", body: form });
}

describe("POST /api/materials/pdf", () => {
  it("extracts text from a text-based PDF", async () => {
    const res = await POST(pdfRequest(await fileFrom("single-page.pdf")));
    expect(res.status).toBe(200);
    expect((await res.json()).text).toContain("Loop Study Guide");
  });

  it("returns 422 NO_EXTRACTABLE_TEXT for an image-only PDF", async () => {
    const res = await POST(pdfRequest(await fileFrom("image-only.pdf")));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("NO_EXTRACTABLE_TEXT");
  });

  it("returns 422 EXTRACTION_FAILED for a malformed PDF", async () => {
    const res = await POST(pdfRequest(await fileFrom("malformed.pdf")));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("EXTRACTION_FAILED");
  });

  it("rejects a non-PDF file with 415", async () => {
    const res = await POST(pdfRequest(new File(["hello"], "notes.txt", { type: "text/plain" })));
    expect(res.status).toBe(415);
  });

  it("rejects a missing file with 400", async () => {
    const res = await POST(new Request("http://localhost/api/materials/pdf", { method: "POST", body: new FormData() }));
    expect(res.status).toBe(400);
  });

  it("rejects an unauthenticated request before parsing", async () => {
    const { authenticate } = await import("@/lib/supabase.server");
    vi.mocked(authenticate).mockRejectedValueOnce(new HttpError(401, "Sign in to continue."));
    const res = await POST(pdfRequest(await fileFrom("single-page.pdf")));
    expect(res.status).toBe(401);
  });
});