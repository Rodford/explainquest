import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({ env: {
  NEXT_PUBLIC_SUPABASE_URL: process.env.EXQ_LOCAL_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.EXQ_LOCAL_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.EXQ_LOCAL_SERVICE_KEY,
} }));
import { authenticate } from '../src/lib/supabase.server';
const enabled = process.env.EXQ_LOCAL_AUTH === '1';
const ids: string[] = [];
const options = { auth: { persistSession: false, autoRefreshToken: false } };
let cleanup: ReturnType<typeof createClient> | undefined;
afterAll(async () => {
  if (!cleanup) return;
  for (const id of ids) {
    const { error } = await cleanup.auth.admin.deleteUser(id);
    expect(error, 'fixture account cleanup').toBeNull();
    const result = await cleanup.from('users').select('id').eq('id', id);
    expect(result.error).toBeNull(); expect(result.data).toEqual([]);
  }
});
it.skipIf(!enabled)('EXQ-96/97: real local signup, profiles, repeat login, isolation and verified identity', async () => {
  const url = process.env.EXQ_LOCAL_URL!;
  expect(['http://127.0.0.1:54321', 'http://localhost:54321']).toContain(url);
  const key = process.env.EXQ_LOCAL_ANON_KEY!;
  cleanup = createClient(url, process.env.EXQ_LOCAL_SERVICE_KEY!, options);
  const settingsResponse = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  expect(settingsResponse.ok).toBe(true);
  const settings = await settingsResponse.json();
  // Explicit scope: this runner verifies the configured local automatic-confirmation flow.
  expect(settings.mailer_autoconfirm, 'Local runner requires automatic email confirmation; no hosted settings are changed').toBe(true);
  const students = [];
  for (let i = 0; i < 2; i++) {
    const client = createClient(url, key, options);
    const email = `exq96-${randomUUID()}@example.com`, password = `Test-${randomUUID()}!`;
    const signup = await client.auth.signUp({ email, password });
    if (signup.data.user) ids.push(signup.data.user.id);
    expect(signup.error, 'signup failed').toBeNull();
    expect(signup.data.user?.email_confirmed_at).toBeTruthy();
    expect(signup.data.session).toBeTruthy();
    const id = signup.data.user!.id;
    const profile = await client.from('users').select('id,display_name,timezone,created_at').eq('id', id);
    expect(profile.error).toBeNull(); expect(profile.data).toHaveLength(1);
    expect(profile.data![0].id).toBe(id);
    students.push({ client, email, password, id, token: signup.data.session!.access_token, created: profile.data![0].created_at });
  }
  const [a, b] = students;
  const update = await a.client.from('users').update({ display_name: 'Preserved test profile', timezone: 'America/New_York' }).eq('id', a.id);
  expect(update.error).toBeNull();
  for (let i = 0; i < 2; i++) {
    expect((await a.client.auth.signOut()).error).toBeNull();
    const login = await a.client.auth.signInWithPassword({ email: a.email, password: a.password });
    expect(login.error).toBeNull();
    a.token = login.data.session!.access_token;
  }
  const rows = await a.client.from('users').select('id,display_name,timezone,created_at');
  expect(rows.error).toBeNull();
  expect(rows.data).toEqual([{ id: a.id, display_name: 'Preserved test profile', timezone: 'America/New_York', created_at: a.created }]);
  const foreign = await b.client.from('users').select('id').eq('id', a.id);
  expect(foreign.error).toBeNull(); expect(foreign.data).toEqual([]);
  const identity = await authenticate(new Request(`http://localhost/api?userId=${b.id}`, {
    method: 'POST', headers: { authorization: `Bearer ${a.token}` }, body: JSON.stringify({ userId: b.id }),
  }));
  expect(identity.userId).toBe(a.id);
  const own = await identity.client.from('users').select('id');
  expect(own.error).toBeNull(); expect(own.data).toEqual([{ id: a.id }]);
  await expect(authenticate(new Request('http://localhost/api', { headers: { authorization: 'Bearer invalid-token' } }))).rejects.toMatchObject({ status: 401 });
  await expect(authenticate(new Request('http://localhost/api'))).rejects.toMatchObject({ status: 401 });
}, 60000);
