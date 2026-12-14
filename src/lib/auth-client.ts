// Client-side session layer (EXQ-104).
//
// What this does:
//   - signUp / signIn / requestRecovery POST to the existing auth routes
//     (/api/auth/[action]) and normalize every response into one AuthResult
//     union the UI can switch on (same shape idea as submit-client's
//     SubmitResult). On a successful sign-in/up it hands the returned tokens to
//     the browser Supabase client so the session persists and auto-refreshes.
//   - getAccessToken / getSessionUser read the current browser session.
//   - signOut clears it.
//   - authFetch is the reusable seam: it attaches `Authorization: Bearer
//     <access_token>` to an API request. Every connected client call (EXQ-106
//     to EXQ-110) can route through authFetch, or read getAccessToken() and pass
//     it to the existing `accessToken?` params on the Week-2 client libs.
//
// Mechanism: Bearer token. The server trusts only the token (authenticate() in
// supabase.server.ts derives userId from it); request bodies can't carry an
// identity because the input schemas are strictObject and reject extra fields.
//
// Everything here takes an injectable `deps` so it can be tested without React,
// the network, or supabase-js, matching the project's mock-first pattern.

import { supabaseBrowser } from "./supabase.client";

export type Credentials = { email: string; password: string };

export type AuthUser = { id: string; email: string | null };

// A discriminated union instead of thrown errors: the UI renders a specific
// state for each outcome, which is easier as data than as exceptions.
export type AuthResult =
  | { ok: true; status: "active"; user: AuthUser } // session established
  | { ok: true; status: "pending"; message: string } // signed up / reset requested, no session yet
  | {
      ok: false;
      kind: "validation" | "invalid" | "rateLimited" | "network" | "unknown";
      message: string;
      fieldErrors?: Record<string, string[]>;
      retryAfterSeconds?: number;
    };

// The slice of the Supabase auth client this module needs. Narrowing to an
// interface lets tests inject an in-memory fake (makeMockSessionClient) instead
// of touching supabase-js.
type SessionLike = {
  access_token: string;
  user: { id: string; email?: string | null };
};
export interface SessionClient {
  setSession(tokens: {
    access_token: string;
    refresh_token: string;
  }): Promise<{ error: { message: string } | null }>;
  getSession(): Promise<{ data: { session: SessionLike | null } }>;
  signOut(): Promise<{ error: { message: string } | null }>;
}

export type AuthDeps = { fetchImpl?: typeof fetch; client?: SessionClient };

// Adapts the real browser Supabase client to SessionClient. Only built when no
// client was injected, so tests (which always inject one) never reach supabase-js.
function defaultClient(): SessionClient {
  const sb = supabaseBrowser();
  return {
    setSession: (tokens) => sb.auth.setSession(tokens),
    getSession: () => sb.auth.getSession(),
    signOut: () => sb.auth.signOut(),
  };
}

const NETWORK_ERROR: AuthResult = {
  ok: false,
  kind: "network",
  message: "Couldn't reach the server. Check your connection and try again.",
};

async function postAuth(
  action: "sign-up" | "sign-in" | "recover",
  body: unknown,
  fetchImpl: typeof fetch
): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const response = await fetchImpl(`/api/auth/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

function mapAuthError(res: { status: number; data: Record<string, unknown> | null }): AuthResult {
  const message = typeof res.data?.error === "string" ? (res.data.error as string) : null;
  const fieldErrors = res.data?.fieldErrors as Record<string, string[]> | undefined;
  switch (res.status) {
    case 400:
      // The auth route returns a generic 400 for bad credentials and a 400 with
      // fieldErrors for schema failures. Distinguish by the presence of fieldErrors.
      if (fieldErrors) {
        return { ok: false, kind: "validation", message: message ?? "Please check the highlighted fields.", fieldErrors };
      }
      return { ok: false, kind: "invalid", message: message ?? "Those details didn't work. Check your email and password." };
    case 429:
      return {
        ok: false,
        kind: "rateLimited",
        message: message ?? "Too many attempts. Try again shortly.",
        retryAfterSeconds: typeof res.data?.retryAfterSeconds === "number" ? (res.data.retryAfterSeconds as number) : undefined,
      };
    default:
      return { ok: false, kind: "unknown", message: message ?? "Something went wrong. Please try again." };
  }
}

// Shared handling for sign-in and sign-up, which both return { user, session }.
// A present session means the account is active; a null session means the server
// accepted the request but a confirmation step is pending (e.g. email confirm).
async function establishSession(
  res: { status: number; data: Record<string, unknown> | null },
  deps: AuthDeps,
  pendingMessage: string
): Promise<AuthResult> {
  if (res.status < 200 || res.status >= 300) return mapAuthError(res);

  const session = (res.data?.session ?? null) as
    | { access_token?: string; refresh_token?: string; user?: { id?: string; email?: string | null } }
    | null;
  const user = (res.data?.user ?? null) as { id?: string; email?: string | null } | null;

  if (session?.access_token && session?.refresh_token) {
    const client = deps.client ?? defaultClient();
    const { error } = await client.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (error) {
      return { ok: false, kind: "unknown", message: "Signed in, but the session couldn't be saved. Please try again." };
    }
    return {
      ok: true,
      status: "active",
      user: { id: user?.id ?? session.user?.id ?? "", email: user?.email ?? session.user?.email ?? null },
    };
  }

  return { ok: true, status: "pending", message: pendingMessage };
}

export async function signIn(creds: Credentials, deps: AuthDeps = {}): Promise<AuthResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let res;
  try {
    res = await postAuth("sign-in", creds, fetchImpl);
  } catch {
    return NETWORK_ERROR;
  }
  return establishSession(res, deps, "Your account needs to be confirmed before you can sign in.");
}

export async function signUp(creds: Credentials, deps: AuthDeps = {}): Promise<AuthResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let res;
  try {
    res = await postAuth("sign-up", creds, fetchImpl);
  } catch {
    return NETWORK_ERROR;
  }
  return establishSession(res, deps, "Check your email to confirm your account, then sign in.");
}

export async function requestRecovery(email: string, deps: AuthDeps = {}): Promise<AuthResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let res;
  try {
    res = await postAuth("recover", { email }, fetchImpl);
  } catch {
    return NETWORK_ERROR;
  }
  if (res.status >= 200 && res.status < 300) {
    const message = typeof res.data?.message === "string" ? (res.data.message as string) : "If an account exists, a reset email was sent.";
    return { ok: true, status: "pending", message };
  }
  return mapAuthError(res);
}

export async function signOut(deps: AuthDeps = {}): Promise<{ ok: boolean; message?: string }> {
  const client = deps.client ?? defaultClient();
  const { error } = await client.signOut();
  if (error) return { ok: false, message: "Couldn't fully sign out. Please try again." };
  return { ok: true };
}

export async function getAccessToken(deps: AuthDeps = {}): Promise<string | null> {
  const client = deps.client ?? defaultClient();
  const { data } = await client.getSession();
  return data.session?.access_token ?? null;
}

export async function getSessionUser(deps: AuthDeps = {}): Promise<AuthUser | null> {
  const client = deps.client ?? defaultClient();
  const { data } = await client.getSession();
  const session = data.session;
  if (!session) return null;
  return { id: session.user.id, email: session.user.email ?? null };
}

// The reusable seam. Attaches the current Bearer token to an API request, or
// sends it bare if there's no session (the server then returns 401, which the
// UI handles). Headers passed by the caller are preserved.
export async function authFetch(input: string, init: RequestInit = {}, deps: AuthDeps = {}): Promise<Response> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const token = await getAccessToken(deps);
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetchImpl(input, { ...init, headers });
}

// Adapter for the existing study clients, which accept a fetch implementation.
// Keep the session token confined to relative, same-origin API paths.
export const studyFetch: typeof fetch = (input, init) => {
  if (typeof input !== "string" || !input.startsWith("/api/")) {
    throw new Error("Expected a local API path.");
  }
  return authFetch(input, init);
};

// ---- Demo/mock seams (for EXQ-105 screens and local preview) ----------------
// Local preview runs with synthetic Supabase settings, so screens need a way to
// exercise the auth flow without the real backend. Compose these two: pass
// makeMockAuthFetch(scenario) as fetchImpl and makeMockSessionClient() as client.

// An in-memory SessionClient: setSession stores tokens, getSession returns them,
// signOut clears them. Good enough to drive getAccessToken/authFetch in a demo.
export function makeMockSessionClient(initial: SessionLike | null = null): SessionClient {
  let session: SessionLike | null = initial;
  return {
    async setSession(tokens) {
      session = { access_token: tokens.access_token, user: { id: "mock-user", email: "student@example.com" } };
      return { error: null };
    },
    async getSession() {
      return { data: { session } };
    },
    async signOut() {
      session = null;
      return { error: null };
    },
  };
}

export type MockAuthScenario = "active" | "pending" | "invalid" | "rateLimited";

// A fake `fetch` for /api/auth/* that returns canned payloads per scenario.
export function makeMockAuthFetch(scenario: MockAuthScenario, delayMs = 500): typeof fetch {
  const mock = async (): Promise<Response> => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    const json = (body: unknown, status: number) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    switch (scenario) {
      case "active":
        return json(
          {
            user: { id: "mock-user", email: "student@example.com" },
            session: { access_token: "mock-access-token", refresh_token: "mock-refresh-token", user: { id: "mock-user", email: "student@example.com" } },
          },
          200
        );
      case "pending":
        return json({ user: { id: "mock-user", email: "student@example.com" }, session: null }, 200);
      case "invalid":
        return json({ error: "Authentication could not be completed. Check your details." }, 400);
      case "rateLimited":
        return json({ error: "Too many attempts. Try again shortly.", retryAfterSeconds: 30 }, 429);
    }
  };
  return mock as unknown as typeof fetch;
}