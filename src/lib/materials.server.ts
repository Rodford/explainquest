import 'server-only';
import { z } from 'zod';
import { admin, authenticate } from './supabase.server';
import { HttpError } from './http';
import { subjectSchema, topicSchema, uuid } from './validation';

export interface SubjectRecord { id: string; user_id: string; name: string; created_at: string; updated_at: string }
export interface TopicRecord { id: string; user_id: string; subject_id: string; title: string; created_at: string; updated_at: string }
const subjectFields = 'id,user_id,name,created_at,updated_at';
const topicFields = 'id,user_id,subject_id,title,created_at,updated_at';
const topicUpdate = z.strictObject({
  title: z.string().trim().min(1).max(200).optional(), subjectId: uuid.optional(),
}).refine(value => value.title !== undefined || value.subjectId !== undefined);
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError(400, 'Check the required fields and identifiers.');
  return result.data;
}
function check(error: { code?: string } | null) {
  if (!error) return;
  if (['23503', '42501'].includes(error.code ?? '')) throw new HttpError(404, 'Material not found or unavailable.');
  if (['23505', '40001', '40P01'].includes(error.code ?? '')) throw new HttpError(409, 'Material changed. Reload before trying again.');
  if (['23514', '23502', '22P02'].includes(error.code ?? '')) throw new HttpError(400, 'Check the required fields and identifiers.');
  throw new HttpError(503, 'Material storage is temporarily unavailable.');
}
function required<T>(data: T | null, error: { code?: string } | null): T {
  check(error);
  if (!data) throw new HttpError(404, 'Material not found or unavailable.');
  return data;
}

/** Create once per HTTP request. Ownership is captured from verified Auth, never input. */
export async function ownedMaterials(request: Request) {
  const { userId, client } = await authenticate(request);
  async function getSubject(id: string): Promise<SubjectRecord> {
    const result = await client.from('subjects').select(subjectFields).eq('user_id', userId).eq('id', parse(uuid, id)).maybeSingle();
    return required(result.data, result.error) as SubjectRecord;
  }
  async function getTopic(id: string): Promise<TopicRecord> {
    const result = await client.from('topics').select(topicFields).eq('user_id', userId).eq('id', parse(uuid, id)).maybeSingle();
    return required(result.data, result.error) as TopicRecord;
  }
  return {
    async listSubjects(): Promise<SubjectRecord[]> {
      const result = await client.from('subjects').select(subjectFields).eq('user_id', userId).order('created_at').order('id');
      check(result.error); return (result.data ?? []) as SubjectRecord[];
    },
    getSubject,
    async createSubject(input: unknown): Promise<SubjectRecord> {
      const { name } = parse(subjectSchema, input);
      const result = await client.from('subjects').insert({ user_id: userId, name }).select(subjectFields).maybeSingle();
      return required(result.data, result.error) as SubjectRecord;
    },
    async updateSubject(id: string, input: unknown): Promise<SubjectRecord> {
      const { name } = parse(subjectSchema, input);
      const result = await client.from('subjects').update({ name }).eq('user_id', userId).eq('id', parse(uuid, id)).select(subjectFields).maybeSingle();
      return required(result.data, result.error) as SubjectRecord;
    },
    // EXQ-94 revokes direct browser deletes. Keep both filters on server-side
    // deletes so the reward-preservation trigger only touches the verified owner.
    async deleteSubject(id: string): Promise<{ id: string }> {
      const result = await admin().from('subjects').delete().eq('user_id', userId).eq('id', parse(uuid, id)).select('id').maybeSingle();
      return required(result.data, result.error);
    },
    async listTopics(subjectId: string): Promise<TopicRecord[]> {
      await getSubject(subjectId);
      const result = await client.from('topics').select(topicFields).eq('user_id', userId).eq('subject_id', subjectId).order('created_at').order('id');
      check(result.error); return (result.data ?? []) as TopicRecord[];
    },
    getTopic,
    async createTopic(input: unknown): Promise<TopicRecord> {
      const { subjectId, title } = parse(topicSchema, input);
      await getSubject(subjectId);
      const result = await client.from('topics').insert({ user_id: userId, subject_id: subjectId, title }).select(topicFields).maybeSingle();
      return required(result.data, result.error) as TopicRecord;
    },
    async updateTopic(id: string, input: unknown): Promise<TopicRecord> {
      const patch = parse(topicUpdate, input);
      await getTopic(id);
      if (patch.subjectId !== undefined) await getSubject(patch.subjectId);
      const values = { ...(patch.title !== undefined ? { title: patch.title } : {}), ...(patch.subjectId !== undefined ? { subject_id: patch.subjectId } : {}) };
      const result = await client.from('topics').update(values).eq('user_id', userId).eq('id', id).select(topicFields).maybeSingle();
      return required(result.data, result.error) as TopicRecord;
    },
    async deleteTopic(id: string): Promise<{ id: string }> {
      const result = await admin().from('topics').delete().eq('user_id', userId).eq('id', parse(uuid, id)).select('id').maybeSingle();
      return required(result.data, result.error);
    },
  };
}
