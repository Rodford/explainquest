import { beforeEach, it, expect, vi } from "vitest";

const m = vi.hoisted(() => ({
  authenticate: vi.fn(),
  readAttempt: vi.fn(),
  checkedId: vi.fn((x: string) => x),
  submit: vi.fn(),
  store: vi.fn(),
  evaluate: vi.fn(),
}));

vi.mock("@/lib/supabase.server", () => ({ authenticate: m.authenticate }));
vi.mock("@/lib/attempt-history", () => ({ checkedId: m.checkedId, readAttempt: m.readAttempt }));
vi.mock("@/lib/store.server", () => ({ submissionStore: m.store }));
vi.mock("@/lib/submission", () => ({ submitExplanation: m.submit }));
vi.mock("@/lib/evaluator.server", () => ({ evaluate: m.evaluate }));

import { POST } from "../src/app/api/attempts/[id]/revision/route";
import { HttpError } from "../src/lib/http";

const id = "11111111-1111-4111-8111-111111111111";
const key = "22222222-2222-4222-8222-222222222222";
const ctx = { params: Promise.resolve({ id }) };
const request = (value: unknown) =>
  new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });

const validBody = { requestKey: key, explanation: "A revised explanation of loops.", difficulty: "beginner" };

beforeEach(() => {
  vi.resetAllMocks();
  m.checkedId.mockImplementation((x: string) => x);
  m.authenticate.mockResolvedValue({ userId: "verified-user", client: {} });
  m.readAttempt.mockResolvedValue({ id: "orig-id", topic_id: "t1" });
  m.store.mockReturnValue({});
  m.submit.mockResolvedValue({ attemptId: "new-id", evaluation: {}, cached: false });
});

it("derives the topic and prior link from the original attempt", async () => {
  const r = await POST(request(validBody), ctx);
  expect(r.status).toBe(201);
  expect(m.readAttempt).toHaveBeenCalledWith({}, "verified-user", id);
  expect(m.submit).toHaveBeenCalledWith(
    "verified-user",
    expect.objectContaining({
      topicId: "t1",
      priorAttemptId: "orig-id",
      explanation: "A revised explanation of loops.",
      difficulty: "beginner",
      requestKey: key,
    }),
    expect.anything(),
    m.evaluate
  );
});

it("rejects a missing or invalid body (400) and never submits", async () => {
  for (const bad of [
    {},
    { requestKey: key, explanation: "", difficulty: "beginner" },
    { requestKey: "bad", explanation: "ok", difficulty: "beginner" },
    { requestKey: key, explanation: "ok", difficulty: "expert" },
  ]) {
    expect((await POST(request(bad), ctx)).status).toBe(400);
  }
  expect(m.submit).not.toHaveBeenCalled();
});

it("requires a valid session (401)", async () => {
  m.authenticate.mockRejectedValue(new HttpError(401, "Sign in."));
  expect((await POST(request(validBody), ctx)).status).toBe(401);
  expect(m.submit).not.toHaveBeenCalled();
});

it("returns 404 when the original attempt can't be read", async () => {
  m.readAttempt.mockRejectedValue(new HttpError(404, "Not found."));
  expect((await POST(request(validBody), ctx)).status).toBe(404);
  expect(m.submit).not.toHaveBeenCalled();
});