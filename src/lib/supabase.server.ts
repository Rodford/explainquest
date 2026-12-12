import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from './env.server';
import { HttpError } from './http';
export const admin = () => createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } });

/** Validate with Auth, never trust request-body IDs or an unverified local session. */
export async function authenticate(request: Request) {
  const header = request.headers.get('authorization');
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw new HttpError(401, 'Sign in to continue.');
  const token = match[1];
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  let result;
  try {
    result = await client.auth.getUser(token);
  } catch {
    throw new HttpError(503, 'Sign-in verification is temporarily unavailable.');
  }
  const { data, error } = result;
  if (error) {
    if (!error.status || error.status >= 500) {
      throw new HttpError(503, 'Sign-in verification is temporarily unavailable.');
    }
    throw new HttpError(401, 'Your session is invalid or expired.');
  }
  if (!data.user?.id || data.user.is_anonymous) {
    throw new HttpError(401, 'Your session is invalid or expired.');
  }
  return { userId: data.user.id, client };
}
