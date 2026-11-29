import {z} from 'zod';
import {authenticate} from '@/lib/supabase.server';
import {parseBody,errorResponse} from '@/lib/http';
import {checkedId} from '@/lib/attempt-history';
import {submissionStore} from '@/lib/store.server';
import {retryEvaluation} from '@/lib/submission';
import {evaluate} from '@/lib/evaluator.server';
const schema=z.strictObject({retryKey:z.uuid()});
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 try{
  const id=checkedId((await context.params).id),body=await parseBody(request,schema);
  const {userId}=await authenticate(request);
  const result=await retryEvaluation(userId,id,body.retryKey,submissionStore(),evaluate);
  return Response.json(result,{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
