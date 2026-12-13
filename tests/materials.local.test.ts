import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({ env: {
  NEXT_PUBLIC_SUPABASE_URL: process.env.EXQ_LOCAL_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.EXQ_LOCAL_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.EXQ_LOCAL_SERVICE_KEY,
} }));
import { ownedMaterials } from '../src/lib/materials.server';
const enabled = process.env.EXQ_LOCAL_AUTH === '1';
const options = { auth: { persistSession: false, autoRefreshToken: false } };
type Materials = Awaited<ReturnType<typeof ownedMaterials>>;
const students: { id: string; token: string; client: SupabaseClient; service: Materials }[] = [];
const fixtureIds: string[] = [];
let admin: SupabaseClient;
describe.skipIf(!enabled)('EXQ-98/99 real local database operations', () => {
  beforeAll(async () => {
    const url = process.env.EXQ_LOCAL_URL!;
    expect(['http://127.0.0.1:54321', 'http://localhost:54321']).toContain(url);
    const key = process.env.EXQ_LOCAL_ANON_KEY!;
    const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    expect(settings.ok).toBe(true);
    expect((await settings.json()).mailer_autoconfirm).toBe(true);
    admin = createClient(url, process.env.EXQ_LOCAL_SERVICE_KEY!, options);
    for (let i = 0; i < 2; i++) {
      const client = createClient(url, key, options);
      const signup = await client.auth.signUp({ email: `exq98-${randomUUID()}@example.com`, password: `Test-${randomUUID()}!` });
      if (signup.data.user) fixtureIds.push(signup.data.user.id);
      expect(signup.error).toBeNull(); expect(signup.data.session).toBeTruthy();
      const token = signup.data.session!.access_token;
      const request = new Request('http://localhost/api?user_id=spoofed', { headers: { authorization: `Bearer ${token}` } });
      students.push({ id: signup.data.user!.id, token, client, service: await ownedMaterials(request) });
    }
  }, 30000);
  afterAll(async () => {
    if (!admin) return;
    for (const id of fixtureIds) {
      expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
      const profile = await admin.from('users').select('id').eq('id', id);
      expect(profile.error).toBeNull(); expect(profile.data).toEqual([]);
    }
  });
  it('creates, lists, reads, renames and deletes an owned subject', async () => {
    const a = students[0];
    const subject = await a.service.createSubject({ name: '  Computer Science  ' });
    expect(subject).toMatchObject({ user_id: a.id, name: 'Computer Science' });
    expect(await a.service.getSubject(subject.id)).toEqual(subject);
    expect(await a.service.listSubjects()).toContainEqual(subject);
    expect(await a.service.updateSubject(subject.id, { name: '  Mathematics  ' })).toMatchObject({ name: 'Mathematics' });
    expect(await a.service.deleteSubject(subject.id)).toEqual({ id: subject.id });
    await expect(a.service.getSubject(subject.id)).rejects.toMatchObject({ status: 404 });
  });
  it('rejects cross-owner subject reads and writes without changing owner data', async () => {
    const [a,b] = students, subject = await a.service.createSubject({ name: 'Private subject' });
    expect((await b.service.listSubjects()).some(s => s.id === subject.id)).toBe(false);
    await expect(b.service.getSubject(subject.id)).rejects.toMatchObject({ status: 404 });
    await expect(b.service.updateSubject(subject.id, { name: 'Stolen' })).rejects.toMatchObject({ status: 404 });
    await expect(b.service.deleteSubject(subject.id)).rejects.toMatchObject({ status: 404 });
    expect(await a.service.getSubject(subject.id)).toEqual(subject);
  });
  it('rejects invalid input, forged ownership and missing subjects', async () => {
    const [a,b] = students, subject = await a.service.createSubject({ name: 'Unchanged' });
    for (const name of ['', '   ', 'x'.repeat(201)]) {
      await expect(a.service.createSubject({ name })).rejects.toMatchObject({ status: 400 });
      await expect(a.service.updateSubject(subject.id, { name })).rejects.toMatchObject({ status: 400 });
    }
    await expect(a.service.createSubject({ name: 'Forged', user_id: b.id })).rejects.toMatchObject({ status: 400 });
    await expect(a.service.updateSubject(subject.id, { name: 'Forged', userId: b.id })).rejects.toMatchObject({ status: 400 });
    for (const op of [() => a.service.getSubject(randomUUID()), () => a.service.updateSubject(randomUUID(), { name: 'Missing' }), () => a.service.deleteSubject(randomUUID())]) {
      await expect(op()).rejects.toMatchObject({ status: 404 });
    }
    expect(await a.service.getSubject(subject.id)).toEqual(subject);
  });
  it('creates, lists, renames and moves an owned topic between owned subjects', async () => {
    const a = students[0], first = await a.service.createSubject({ name: 'First' }), second = await a.service.createSubject({ name: 'Second' });
    const topic = await a.service.createTopic({ subjectId: first.id, title: '  Loops  ' });
    expect(topic).toMatchObject({ user_id: a.id, subject_id: first.id, title: 'Loops' });
    expect(await a.service.listTopics(first.id)).toEqual([topic]);
    expect(await a.service.listTopics(second.id)).toEqual([]);
    expect(await a.service.updateTopic(topic.id, { title: 'Iteration', subjectId: second.id })).toMatchObject({ user_id: a.id, title: 'Iteration', subject_id: second.id });
    expect(await a.service.listTopics(first.id)).toEqual([]);
    expect((await a.service.listTopics(second.id)).map(t => t.id)).toEqual([topic.id]);
  });
  it('rejects foreign topic access and foreign or missing parents, with no mutations', async () => {
    const [a,b] = students, sa = await a.service.createSubject({ name: 'Owner A' }), sb = await b.service.createSubject({ name: 'Owner B' });
    const topic = await a.service.createTopic({ subjectId: sa.id, title: 'Private topic' });
    await expect(b.service.getTopic(topic.id)).rejects.toMatchObject({ status: 404 });
    await expect(b.service.listTopics(sa.id)).rejects.toMatchObject({ status: 404 });
    await expect(b.service.updateTopic(topic.id, { title: 'Changed', subjectId: sb.id })).rejects.toMatchObject({ status: 404 });
    await expect(b.service.deleteTopic(topic.id)).rejects.toMatchObject({ status: 404 });
    await expect(b.service.createTopic({ subjectId: sa.id, title: 'Foreign' })).rejects.toMatchObject({ status: 404 });
    for (const subjectId of [sb.id, randomUUID()]) {
      await expect(a.service.updateTopic(topic.id, { title: 'Must not change', subjectId })).rejects.toMatchObject({ status: 404 });
    }
    await expect(a.service.createTopic({ subjectId: randomUUID(), title: 'Missing parent' })).rejects.toMatchObject({ status: 404 });
    await expect(a.service.getTopic(randomUUID())).rejects.toMatchObject({ status: 404 });
    expect(await a.service.getTopic(topic.id)).toEqual(topic);
    expect(await a.service.listTopics(sa.id)).toEqual([topic]);
  });
  it('rejects empty topics, invalid IDs, empty updates and ownership injection', async () => {
    const [a,b] = students, subject = await a.service.createSubject({ name: 'Validation' });
    const topic = await a.service.createTopic({ subjectId: subject.id, title: 'Stable' });
    for (const title of ['', '  ', 'x'.repeat(201)]) {
      await expect(a.service.createTopic({ subjectId: subject.id, title })).rejects.toMatchObject({ status: 400 });
      await expect(a.service.updateTopic(topic.id, { title })).rejects.toMatchObject({ status: 400 });
    }
    for (const patch of [{}, { user_id: b.id }, { title: 'Forged', userId: b.id }, { subjectId: 'invalid' }]) {
      await expect(a.service.updateTopic(topic.id, patch)).rejects.toMatchObject({ status: 400 });
    }
    await expect(a.service.createTopic({ subjectId: subject.id, title: 'Forged', user_id: b.id })).rejects.toMatchObject({ status: 400 });
    await expect(a.service.getTopic('invalid')).rejects.toMatchObject({ status: 400 });
    expect(await a.service.getTopic(topic.id)).toEqual(topic);
  });
  async function learningRecords(owner: typeof students[number], topicId: string) {
    const notes = await owner.client.from('reference_notes').insert({ user_id: owner.id, topic_id: topicId, content: 'Original notes' });
    expect(notes.error).toBeNull();
    const attempts: string[] = [];
    for (let i = 0; i < 2; i++) {
      const attemptId = randomUUID();
      const attempt = await admin.from('attempts').insert({ id: attemptId, user_id: owner.id, topic_id: topicId,
        explanation_text: `Explanation ${i}`, difficulty: 'beginner', prior_attempt_id: attempts[0] ?? null,
        topic_title_snapshot: 'Snapshot', reference_notes_snapshot: 'Original notes', status: 'completed', request_key: randomUUID(), request_payload: {} });
      expect(attempt.error).toBeNull(); attempts.push(attemptId);
      const result = await admin.from('evaluations').insert({ user_id: owner.id, attempt_id: attemptId, strengths: ['clear'], gaps: [],
        feedback_text: 'Good', follow_up_question: 'Why?', match_score: 80, needs_more_context: false,
        rubric_version: 'fixture', criterion_results: [], model_identifier: 'mock', prompt_version: 'fixture' });
      expect(result.error).toBeNull();
    }
    return attempts;
  }
  it.each(['topic','subject'])('%s deletion cascades notes, original, revision and feedback without affecting another student', async kind => {
    const [a,b] = students, sa = await a.service.createSubject({ name: 'Cascade' }), sb = await b.service.createSubject({ name: 'Keep' });
    const ta = await a.service.createTopic({ subjectId: sa.id, title: 'Delete' }), tb = await b.service.createTopic({ subjectId: sb.id, title: 'Keep' });
    const attemptIds = await learningRecords(a, ta.id), otherIds = await learningRecords(b, tb.id);
    const before = await admin.from('attempts').select('id,explanation_text,reference_notes_snapshot').in('id', attemptIds);
    expect(before.error).toBeNull();
    expect((await a.client.from('reference_notes').update({ content: 'Edited later' }).eq('topic_id', ta.id)).error).toBeNull();
    const after = await admin.from('attempts').select('id,explanation_text,reference_notes_snapshot').in('id', attemptIds);
    expect(after.error).toBeNull(); expect(after.data).toEqual(before.data);
    if (kind === 'topic') await a.service.deleteTopic(ta.id); else await a.service.deleteSubject(sa.id);
    for (const [table, column, ids] of [['topics','id',[ta.id]], ['reference_notes','topic_id',[ta.id]], ['attempts','id',attemptIds], ['evaluations','attempt_id',attemptIds]] as const) {
      const result = await admin.from(table).select('*').in(column, [...ids]);
      expect(result.error).toBeNull(); expect(result.data).toEqual([]);
    }
    expect(await b.service.getTopic(tb.id)).toEqual(tb);
    const other = await b.client.from('evaluations').select('attempt_id').in('attempt_id', otherIds);
    expect(other.error).toBeNull(); expect(other.data).toHaveLength(2);
    await expect(a.service.deleteTopic(ta.id)).rejects.toMatchObject({ status: 404 });
  });
  it('rejects missing and invalid credentials before providing material operations', async () => {
    await expect(ownedMaterials(new Request('http://localhost/api'))).rejects.toMatchObject({ status: 401 });
    await expect(ownedMaterials(new Request('http://localhost/api', { headers: { authorization: 'Bearer forged' } }))).rejects.toMatchObject({ status: 401 });
  });
});
