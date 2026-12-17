import 'server-only';
import { z } from 'zod';
import { HttpError } from './http';
import { checkInstructorGrant } from './instructor.server';
import { authenticate } from './supabase.server';
import { subjectSchema, uuid } from './validation';

export interface ClassRecord {
  id: string;
  name: string;
}

export interface ClassMaterial {
  id: string;
  classId: string;
  title: string;
  content: string;
  updatedAt: string;
}

export const classInput = subjectSchema;
export const materialInput = z.strictObject({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(50000),
});
export const materialPatch = materialInput.partial().refine(
  value => value.title !== undefined || value.content !== undefined
);
const materialFields = 'id,classId:class_id,title,content,updatedAt:updated_at';
const unavailable = () => new HttpError(404, 'Class or material unavailable.');

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, 'Check the required fields and identifiers.');
  return result.data;
}

function check(error: { code: string } | null) {
  if (!error) return;
  if (error.code === '23503') throw unavailable();
  if (error.code === '42501') throw new HttpError(403, 'Permission denied.');
  throw new HttpError(503, 'Class storage is temporarily unavailable.');
}

function row<T>({ data, error }: { data: T | null; error: { code: string } | null }): NonNullable<T> {
  check(error);
  if (!data) throw unavailable();
  return data;
}

export async function classService(request: Request) {
  const session = await authenticate(request);
  const { client } = session;

  async function visibleClass(classId: string) {
    return row(await client.from('classes').select('id,instructor_id')
      .eq('id', parse(uuid, classId)).maybeSingle<{ id: string; instructor_id: string }>());
  }

  async function requireOwner(classId: string) {
    const course = await visibleClass(classId);
    if (course.instructor_id !== session.userId) throw new HttpError(403, 'Only the instructor can manage this class.');
    await checkInstructorGrant(session);
  }

  return {
    async listClasses(): Promise<ClassRecord[]> {
      const result = await client.from('classes').select('id,name').order('name').order('id');
      check(result.error);
      return result.data ?? [];
    },
    async createClass(input: unknown) {
      const values = parse(classInput, input);
      await checkInstructorGrant(session);
      return row(await client.from('classes').insert(values).select('id,name').maybeSingle<ClassRecord>());
    },
    async enrollStudent(classId: string, studentId: string) {
      const student = parse(uuid, studentId);
      await requireOwner(classId);
      const result = await client.from('class_memberships').upsert(
        { class_id: classId, student_id: student },
        { onConflict: 'class_id,student_id', ignoreDuplicates: true }
      );
      check(result.error);
    },
    async removeStudent(classId: string, studentId: string) {
      const student = parse(uuid, studentId);
      await requireOwner(classId);
      const result = await client.from('class_memberships').delete()
        .eq('class_id', classId).eq('student_id', student);
      check(result.error);
    },
    async listMaterials(classId: string): Promise<ClassMaterial[]> {
      await visibleClass(classId);
      const result = await client.from('class_materials').select(materialFields)
        .eq('class_id', classId).order('created_at').order('id');
      check(result.error);
      return result.data ?? [];
    },
    async createMaterial(classId: string, input: unknown) {
      const values = parse(materialInput, input);
      await requireOwner(classId);
      return row(await client.from('class_materials').insert({ class_id: classId, ...values })
        .select(materialFields).maybeSingle<ClassMaterial>());
    },
    async updateMaterial(classId: string, materialId: string, input: unknown) {
      const id = parse(uuid, materialId);
      const values = parse(materialPatch, input);
      await requireOwner(classId);
      return row(await client.from('class_materials').update(values)
        .eq('class_id', classId).eq('id', id).select(materialFields).maybeSingle<ClassMaterial>());
    },
  };
}
