import { z } from 'zod';
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class RateLimitError extends HttpError {
  constructor(message:string,public retryAfterSeconds:number){super(429,message);}
}
export class ValidationError extends HttpError {
  constructor(public fieldErrors: Record<string, string[]>, public formErrors: string[]) {
    super(400, 'Please check the highlighted fields.');
  }
}
export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(400, 'Content-Type must be application/json.');
  }
  // Enforce a byte cap while streaming; Content-Length alone is not trustworthy.
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'A JSON body is required.');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 256000) { await reader.cancel(); throw new HttpError(400, 'Request body is too large.'); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
    const input: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const result = schema.safeParse(input);
    if (!result.success) {
      const fieldErrors: Record<string, string[]> = Object.create(null);
      const formErrors: string[] = [];
      for (const issue of result.error.issues.slice(0, 10)) {
        // Never echo unknown property names or submitted values (including passwords).
        const message = issue.code === 'unrecognized_keys' ? 'Unexpected fields are not allowed.' : issue.message;
        const field = issue.path.join('.');
        if (field) (fieldErrors[field] ??= []).push(message);
        else formErrors.push(message);
      }
      throw new ValidationError(fieldErrors, formErrors);
    }
    return result.data;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Invalid JSON body.');
  } finally { reader.releaseLock(); }
}
export function errorResponse(e: unknown) {
  const body = e instanceof ValidationError
    ? { error: e.message, fieldErrors: e.fieldErrors, formErrors: e.formErrors }
    : { error: e instanceof HttpError ? e.message : 'The request could not be completed.' };
  const headers:Record<string,string>={'Cache-Control':'no-store'};
  if(e instanceof RateLimitError)headers['Retry-After']=String(e.retryAfterSeconds);
  return Response.json(e instanceof RateLimitError?{...body,retryAfterSeconds:e.retryAfterSeconds}:body, { status: e instanceof HttpError ? e.status : 500, headers });
}
