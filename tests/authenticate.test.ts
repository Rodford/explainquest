import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createClient: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({ env: {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-test-key', SUPABASE_SERVICE_ROLE_KEY: 'unused-admin-key',
} }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
import { authenticate } from '../src/lib/supabase.server';
import { errorResponse } from '../src/lib/http';
const client = { auth: { getUser: mocks.getUser } };
const request = (authorization?: string) => new Request('http://localhost/api?user_id=attacker', {
  method: 'POST', headers: authorization ? { authorization } : {},
  body: JSON.stringify({ userId: 'attacker', user_id: 'attacker' }),
});
beforeEach(() => {
  vi.resetAllMocks(); mocks.createClient.mockReturnValue(client);
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'verified-student' } }, error: null });
});
it.each([undefined, '', 'Basic abc', 'Bearer ', 'Bearer one two'])('rejects malformed credentials (%s) before contacting Auth', async header => {
  await expect(authenticate(request(header))).rejects.toMatchObject({ status: 401 });
  expect(mocks.createClient).not.toHaveBeenCalled();
});
it('uses the verified identity and a student-scoped client, ignoring submitted IDs', async () => {
  const result = await authenticate(request('bearer valid-token'));
  expect(result).toEqual({ userId: 'verified-student', client });
  expect(mocks.getUser).toHaveBeenCalledWith('valid-token');
  expect(mocks.createClient).toHaveBeenCalledWith('https://example.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer valid-token' } },
  });
});
it.each(['invalid token', 'expired token'])('rejects %s without returning an identity', async message => {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: { status: 401, message } });
  await expect(authenticate(request('Bearer bad-token'))).rejects.toMatchObject({ status: 401, message: 'Your session is invalid or expired.' });
});
it.each([null, { id: '' }, { id: 'guest', is_anonymous: true }])('rejects missing identity or anonymous guest (%j)', async user => {
  mocks.getUser.mockResolvedValue({ data: { user }, error: null });
  await expect(authenticate(request('Bearer token'))).rejects.toMatchObject({ status: 401 });
});
it.each(['throw', 'response'])('maps Auth outages to a safe 503 (%s)', async mode => {
  if (mode === 'throw') mocks.getUser.mockRejectedValue(new Error('sensitive provider diagnostics'));
  else mocks.getUser.mockResolvedValue({ data: { user: null }, error: { status: 503, message: 'sensitive provider diagnostics' } });
  try { await authenticate(request('Bearer private-token')); throw new Error('Expected failure'); }
  catch (error) {
    const response = errorResponse(error);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Sign-in verification is temporarily unavailable.' });
  }
});
