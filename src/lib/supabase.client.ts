// Browser-only Supabase client (EXQ-104).
// This is the single place the app creates a client-side Supabase instance.
// It holds the signed-in session in the browser (persisted + auto-refreshed) so
// that auth-client.ts can read the current access token and attach it to every
// API call as `Authorization: Bearer <token>`. The server validates that token
// in authenticate() (src/lib/supabase.server.ts).
//
// Only auth-client.ts should import this module. Everything else goes through
// auth-client's getAccessToken()/authFetch() so the session plumbing stays in
// one testable place.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "./env.public";

let instance: SupabaseClient | null = null;

// Lazily created singleton. We don't build it at module load because the client
// only makes sense in the browser and only when the public env is configured;
// building eagerly would throw during SSR/import.
export function supabaseBrowser(): SupabaseClient {
  if (instance) return instance;
  const { supabaseUrl, supabaseAnonKey } = publicEnv;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase browser client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
  instance = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // The app never receives auth tokens in the URL (no magic-link callback
      // page in this flow), so don't parse the URL on load.
      detectSessionInUrl: false,
    },
  });
  return instance;
}