import { describe, it, expect, vi, beforeEach } from "vitest";
import { HttpError } from "../src/lib/http";

// Route-level proof for the two EXQ-104 security rules, using /api/attempts as a
// representative protected route:
//   - a request with no valid session is rejected (401)
//   - a request body cannot smuggle a userId to override the token's identity
// parseBody + explanationSchema are the real implementations here on purpose, so
// the strictObject guard actually runs.

const { authenticate, submitExplanation, evaluate } = vi.hoisted(() => ({
  authenticate: vi.fn(),
  submitExplanation: vi.fn(),
  evaluate: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase.server", () => ({ authenticate }));
vi.mock("@/lib/store.server", () => ({ submissionStore: () => ({}) }));
vi.mock("@/lib/evaluator.server", () => ({ evaluate }));
vi.mock("@/lib/submission", () => ({ submitExplanation }));

import { POST } from "../src/app/api/attempts/route";

const UUID = "00000000-0000-4000-8000-000000000000";

const validBody = {
  topicId: UUID,
  requestKey: UUID,
  explanation: "A while loop repeats its body as long as the condition stays true.",
  difficulty: "beginner" as const,
  priorAttemptId: null,
};

function post(body: unknown, auth?: string) {
  return new Request("http://localhost/api/attempts", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  authenticate.mockReset();
  submitExplanation.mockReset();
  authenticate.mockImplementation(async (req: Request) => {
    const header = req.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Sign in to continue.");
    return { userId: "user-from-token", client: {} };
  });
  submitExplanation.mockResolvedValue({ ok: true, cached: false, attemptId: "a1", evaluation: {} });
});

describe("protected route guards (POST /api/attempts)", () => {
  it("rejects a request with no session (401) and never reaches the store", async () => {
    const res = await POST(post(validBody));
    expect(res.status).toBe(401);
    expect(submitExplanation).not.toHaveBeenCalled();
  });

  it("rejects a body that smuggles a userId field (400) and never reaches the store", async () => {
    const res = await POST(post({ ...validBody, userId: "attacker" }, "Bearer good-token"));
    expect(res.status).toBe(400);
    expect(submitExplanation).not.toHaveBeenCalled();
  });

  it("uses the token's identity, not anything from the body, on success", async () => {
    const res = await POST(post(validBody, "Bearer good-token"));
    expect(res.status).toBe(201);
    // The store is called with the id authenticate() derived from the token.
    expect(submitExplanation).toHaveBeenCalledTimes(1);
    expect(submitExplanation.mock.calls[0][0]).toBe("user-from-token");
  });
});