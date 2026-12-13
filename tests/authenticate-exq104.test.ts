import { describe, it, expect, vi, beforeEach } from "vitest";

// Test the real authenticate() guard, with supabase-js and env mocked so no
// network or real keys are needed. This proves two EXQ-104 "Done when" rules:
// protected requests reject missing/invalid sessions, and identity comes from
// the validated token.

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env.server", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser } }),
}));

import { authenticate } from "@/lib/supabase.server";

const withAuth = (value?: string) =>
  new Request("http://localhost/api/attempts", {
    method: "POST",
    headers: value ? { authorization: value } : {},
  });

beforeEach(() => {
  getUser.mockReset();
});

describe("authenticate()", () => {
  it("rejects a request with no Authorization header (401) and never calls Supabase", async () => {
    await expect(authenticate(withAuth())).rejects.toMatchObject({ status: 401 });
    expect(getUser).not.toHaveBeenCalled();
  });

  it("rejects a non-Bearer Authorization header (401)", async () => {
    await expect(authenticate(withAuth("Basic abc123"))).rejects.toMatchObject({ status: 401 });
    expect(getUser).not.toHaveBeenCalled();
  });

  it("rejects an invalid or expired token (401)", async () => {
    getUser.mockResolvedValue({
    data: { user: null },
    error: { status: 401, message: "bad jwt" },
    });
    await expect(authenticate(withAuth("Bearer expired-token"))).rejects.toMatchObject({ status: 401 });
    expect(getUser).toHaveBeenCalledWith("expired-token");
  });

  it("returns the userId from the validated token on success", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-123" } }, error: null });
    const result = await authenticate(withAuth("Bearer good-token"));
    expect(result.userId).toBe("user-123");
    expect(getUser).toHaveBeenCalledWith("good-token");
  });
});
