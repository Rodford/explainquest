import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ authenticate: vi.fn(), from: vi.fn(), result: { data: null as unknown, error: null as unknown } }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase.server', () => ({ authenticate: mocks.authenticate, admin: () => ({from: mocks.from}) }));
import { ownedMaterials } from '../src/lib/materials.server';
const id = '11111111-1111-4111-8111-111111111111';
const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), maybeSingle: vi.fn() };
beforeEach(() => {
  vi.resetAllMocks(); mocks.result = { data: null, error: null };
  for (const fn of Object.values(query)) fn.mockReturnValue(query);
  query.maybeSingle.mockImplementation(async () => mocks.result);
  mocks.from.mockReturnValue(query);
  mocks.authenticate.mockResolvedValue({ userId: id, client: { from: mocks.from } });
});
it.each([
  ['23503', 404], ['42501', 404], ['23505', 409], ['23514', 400], ['XX000', 503],
])('maps database error %s to a safe %i response', async (code, status) => {
  const service = await ownedMaterials(new Request('http://localhost/api'));
  mocks.result.error = { code, message: 'sensitive internal details' };
  await expect(service.createSubject({ name: 'Subject' })).rejects.toMatchObject({ status });
  await expect(service.createSubject({ name: 'Subject' })).rejects.not.toHaveProperty('message', 'sensitive internal details');
});
it('never provides a service when authentication fails', async () => {
  mocks.authenticate.mockRejectedValue(new Error('Authentication failed'));
  await expect(ownedMaterials(new Request('http://localhost/api'))).rejects.toThrow('Authentication failed');
  expect(mocks.from).not.toHaveBeenCalled();
});
it('rejects ownership injection before database mutation', async () => {
  const service = await ownedMaterials(new Request('http://localhost/api'));
  await expect(service.createSubject({ name: 'Subject', user_id: id })).rejects.toMatchObject({ status: 400 });
  await expect(service.createTopic({ title: 'Topic', subjectId: id, userId: id })).rejects.toMatchObject({ status: 400 });
  expect(mocks.from).not.toHaveBeenCalled();
});
it('treats zero-row updates/deletes as not found instead of reporting success', async () => {
  const service = await ownedMaterials(new Request('http://localhost/api'));
  await expect(service.updateSubject(id, { name: 'Name' })).rejects.toMatchObject({ status: 404 });
  const target = '22222222-2222-4222-8222-222222222222';
  for (const remove of [service.deleteSubject, service.deleteTopic]) {
    query.eq.mockClear();
    await expect(remove(target)).rejects.toMatchObject({ status: 404 });
    expect(query.eq.mock.calls).toEqual([['user_id', id], ['id', target]]);
  }
});
