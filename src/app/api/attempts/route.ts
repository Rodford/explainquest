import { authenticate } from '@/lib/supabase.server';
import { parseBody, errorResponse } from '@/lib/http';
import { explanationSchema } from '@/lib/validation';
import { submissionStore } from '@/lib/store.server';
import { evaluate } from '@/lib/evaluator.server';
import { submitExplanation } from '@/lib/submission';
export async function POST(request: Request) {
  try {
    const input = await parseBody(request, explanationSchema);
    const { userId } = await authenticate(request);
    const result = await submitExplanation(userId, input, submissionStore(), evaluate);
    return Response.json(result, {status:result.cached?200:201,headers:{'Cache-Control':'private, no-store'}});
  } catch(e) { return errorResponse(e); }
}
