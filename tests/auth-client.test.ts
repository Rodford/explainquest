import { describe, it, expect, vi } from "vitest";
import {
  signIn,
  signUp,
  signOut,
  requestRecovery,
  getAccessToken,
  getSessionUser,
  authFetch,
  makeMockSessionClient,
  type SessionClient,
} from "../src/lib/auth-client";

// A spyable SessionClient wrapping the in-memory mock, so tests can assert that
// setSession/signOut were (or weren't) called.
function spyClient(initial = null) {
  const inner = makeMockSessionClient(initial);
  const client: SessionClient = {
    setSession: vi.fn(inner.setSession),
    getSession: vi.fn(inner.getSession),
    signOut: vi.fn(inner.signOut),
  };
  return client;
}

// A fetch that returns one canned JSON response, and records what it was called with.
function fetchReturning(body: unknown, status: number) {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  );
}

const creds = { email: "student@example.com", password: "a-long-password" };

describe("auth-client signIn", () => {
  it("stores the session and returns the active user", async () => {
    const client = spyClient();
    const fetchImpl = fetchReturning(
      {
        user: { id: "user-7", email: "student@example.com" },
        session: { access_token: "tok-abc", refresh_token: "ref-abc", user: { id: "user-7" } },
      },
      200
    );

    const result = await signIn(creds, { fetchImpl, client });

    expect(result).toEqual({ ok: true, status: "active", user: { id: "user-7", email: "student@example.com" } });
    expect(client.setSession).toHaveBeenCalledWith({ access_token: "tok-abc", refresh_token: "ref-abc" });
    // The session is now readable through the same client.
    expect(await getAccessToken({ client })).toBe("tok-abc");
  });

  it("returns an 'invalid' result for bad credentials and leaks no token", async () => {
    const client = spyClient();
    const fetchImpl = fetchReturning({ error: "Authentication could not be completed. Check your details." }, 400);

    const result = await signIn(creds, { fetchImpl, client });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.kind).toBe("invalid");
    expect(client.setSession).not.toHaveBeenCalled();
    // Nothing token-shaped escapes to the UI layer.
    expect(JSON.stringify(result)).not.toMatch(/tok|access_token|refresh/i);
  });

  it("maps schema failures to a 'validation' result with fieldErrors", async () => {
    const fetchImpl = fetchReturning({ error: "Please check the highlighted fields.", fieldErrors: { password: ["Too short"] } }, 400);
    const result = await signIn(creds, { fetchImpl, client: spyClient() });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.kind).toBe("validation");
    expect(result.fieldErrors).toEqual({ password: ["Too short"] });
  });

  it("maps a network failure to a 'network' result", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    const result = await signIn(creds, { fetchImpl, client: spyClient() });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.kind).toBe("network");
  });

  it("maps 429 to a rateLimited result with retryAfterSeconds", async () => {
    const fetchImpl = fetchReturning({ error: "Slow down.", retryAfterSeconds: 42 }, 429);
    const result = await signIn(creds, { fetchImpl, client: spyClient() });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.kind).toBe("rateLimited");
    expect(result.retryAfterSeconds).toBe(42);
  });
});

describe("auth-client signUp", () => {
  it("returns 'pending' when confirmation is required (no session)", async () => {
    const client = spyClient();
    const fetchImpl = fetchReturning({ user: { id: "user-9", email: "student@example.com" }, session: null }, 200);

    const result = await signUp(creds, { fetchImpl, client });

    expect(result).toEqual({ ok: true, status: "pending", message: "Check your email to confirm your account, then sign in." });
    expect(client.setSession).not.toHaveBeenCalled();
  });
});

describe("auth-client recovery", () => {
  it("always returns the generic pending message", async () => {
    const fetchImpl = fetchReturning({ message: "If an account exists, a reset email was requested." }, 200);
    const result = await requestRecovery("student@example.com", { fetchImpl, client: spyClient() });
    expect(result).toEqual({ ok: true, status: "pending", message: "If an account exists, a reset email was requested." });
  });
});

describe("auth-client session reads", () => {
  it("getAccessToken returns null when there is no session", async () => {
    expect(await getAccessToken({ client: spyClient() })).toBeNull();
  });

  it("getSessionUser returns the user when signed in, null otherwise", async () => {
    const signedOut = spyClient();
    expect(await getSessionUser({ client: signedOut })).toBeNull();

    const signedIn = makeMockSessionClient({ access_token: "tok", user: { id: "user-3", email: "s@example.com" } });
    expect(await getSessionUser({ client: signedIn })).toEqual({ id: "user-3", email: "s@example.com" });
  });

  it("signOut clears the session", async () => {
    const client = makeMockSessionClient({ access_token: "tok", user: { id: "user-3" } });
    expect(await getAccessToken({ client })).toBe("tok");
    const result = await signOut({ client });
    expect(result.ok).toBe(true);
    expect(await getAccessToken({ client })).toBeNull();
  });
});

describe("authFetch", () => {
  // Typed with the real fetch signature so mock.calls carries the (input, init)
  // argument tuple. Without the params, TS infers an empty-tuple call type and
  // won't let us read init.
  const okFetch = () =>
    vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(new Response("{}", { status: 200 }))
    );

  it("attaches a Bearer header when a session exists", async () => {
    const client = makeMockSessionClient({ access_token: "tok-xyz", user: { id: "user-1" } });
    const fetchImpl = okFetch();

    await authFetch("/api/topics", { method: "GET" }, { fetchImpl, client });

    const [, init] = fetchImpl.mock.calls[0];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok-xyz");
  });

  it("omits Authorization when there is no session", async () => {
    const client = spyClient();
    const fetchImpl = okFetch();

    await authFetch("/api/topics", {}, { fetchImpl, client });

    const [, init] = fetchImpl.mock.calls[0];
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });

  it("preserves caller-supplied headers", async () => {
    const client = makeMockSessionClient({ access_token: "tok", user: { id: "user-1" } });
    const fetchImpl = okFetch();

    await authFetch("/api/topics", { headers: { "Content-Type": "application/json" } }, { fetchImpl, client });

    const [, init] = fetchImpl.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });
});