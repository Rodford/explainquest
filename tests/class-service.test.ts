import { createClient } from '@supabase/supabase-js';
import { beforeEach, expect, it, vi } from 'vitest';
import { authenticate } from '../src/lib/supabase.server';
import { classService } from '../src/lib/classes.server';

vi.mock('server-only', () => ({}));
vi.mock('../src/lib/supabase.server', () => ({ authenticate: vi.fn() }));

const owner = '11111111-1111-4111-8111-111111111111';
const course = '22222222-2222-4222-8222-222222222222';
const material = '33333333-3333-4333-8333-333333333333';
const fetchMock = vi.fn<typeof fetch>();
const service = () => classService(new Request('http://localhost'));
const reply = (data: unknown) => fetchMock.mockResolvedValueOnce(Response.json(data));
beforeEach(() => {
  fetchMock.mockReset();
  const client = createClient('http://localhost:54321', 'fixture', {
    global: { fetch: fetchMock }, auth: { persistSession: false, autoRefreshToken: false },
  });
  vi.mocked(authenticate).mockResolvedValue({ client, userId: owner });
});

it('rejects unverified requests before querying storage', async () => {
  vi.mocked(authenticate).mockRejectedValueOnce(new Error('Sign in'));
  await expect(service()).rejects.toThrow('Sign in');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('rejects unexpected fields, empty patches and invalid identifiers', async () => {
  const classes = await service();
  await expect(classes.createClass({ name: 'Reading', instructor_id: owner })).rejects.toMatchObject({ status: 400 });
  await expect(classes.updateMaterial(course, material, {})).rejects.toMatchObject({ status: 400 });
  await expect(classes.createMaterial(course, { title: 'Week one', content: 'text', class_id: course }))
    .rejects.toMatchObject({ status: 400 });
  await expect(classes.removeStudent(course, 'invalid')).rejects.toMatchObject({ status: 400 });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('distinguishes an inaccessible class from a visible class managed by another user', async () => {
  const classes = await service();
  reply([]);
  await expect(classes.listMaterials(course)).rejects.toMatchObject({ status: 404 });
  reply([{ id: course, instructor_id: material }]);
  await expect(classes.enrollStudent(course, owner)).rejects.toMatchObject({ status: 403 });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('scopes material edits to both identifiers and reports a missing match', async () => {
  const classes = await service();
  reply([{ id: course, instructor_id: owner }]);
  reply([{ user_id: owner }]);
  reply([]);
  await expect(classes.updateMaterial(course, material, { content: 'Updated' })).rejects.toMatchObject({ status: 404 });
  const [url, options] = fetchMock.mock.calls[2];
  const filters = new URL(String(url)).searchParams;
  expect(filters.get('class_id')).toBe('eq.' + course);
  expect(filters.get('id')).toBe('eq.' + material);
  expect(options?.method).toBe('PATCH');
});
