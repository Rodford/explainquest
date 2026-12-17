import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase.server', () => ({ authenticate: vi.fn() }));
import { authenticate } from '@/lib/supabase.server';
import { requireInstructor } from '@/lib/instructor.server';

it('uses the verified identity and rechecks the grant on every call', async () => {
  const request = new Request('http://localhost/api/classes');
  const maybeSingle = vi.fn().mockResolvedValueOnce({data:{user_id:'owner'}})
    .mockResolvedValueOnce({data:null}).mockResolvedValueOnce({error:{code:'offline'}});
  const eq = vi.fn(() => ({maybeSingle}));
  const client = {from: vi.fn(() => ({select: () => ({eq})}))};
  const session = {userId:'owner', client};
  vi.mocked(authenticate).mockResolvedValue(session as unknown as Awaited<ReturnType<typeof authenticate>>);
  expect(await requireInstructor(request)).toBe(session);
  expect(eq).toHaveBeenCalledWith('user_id','owner');
  await expect(requireInstructor(request)).rejects.toMatchObject({status:403});
  await expect(requireInstructor(request)).rejects.toMatchObject({status:503});
  vi.mocked(authenticate).mockRejectedValueOnce(Object.assign(new Error(),{status:401}));
  await expect(requireInstructor(request)).rejects.toMatchObject({status:401});
  expect(client.from).toHaveBeenCalledTimes(3);
});
