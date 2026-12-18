import 'server-only';
import { HttpError } from './http';
import { authenticate } from './supabase.server';

export async function checkInstructorGrant(session: Awaited<ReturnType<typeof authenticate>>) {
  const { data, error } = await session.client.from('instructor_grants')
    .select('user_id').eq('user_id', session.userId).maybeSingle();
  if (error) throw new HttpError(503, 'Instructor access could not be verified.');
  if (!data) throw new HttpError(403, 'Instructor access is required.');
}

/** Check current database authority on every instructor request, including existing sessions. */
export async function requireInstructor(request: Request) {
  const session = await authenticate(request);
  await checkInstructorGrant(session);
  return session;
}
