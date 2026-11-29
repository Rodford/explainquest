import {authenticate} from '@/lib/supabase.server';
import {errorResponse,parseBody} from '@/lib/http';
import {checkedId,readAttempt} from '@/lib/attempt-history';
import {explanationSchema} from '@/lib/validation';
import {submitExplanation} from '@/lib/submission';
import {submissionStore} from '@/lib/store.server';
import {evaluate} from '@/lib/evaluator.server';
const revisionSchema=explanationSchema.omit({topicId:true,priorAttemptId:true});
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 try{
  const id=checkedId((await context.params).id),body=await parseBody(request,revisionSchema);
  const {client,userId}=await authenticate(request);
  const prior=await readAttempt(client,userId,id);
  const result=await submitExplanation(userId,{...body,topicId:prior.topic_id,priorAttemptId:prior.id},submissionStore(),evaluate);
  return Response.json(result,{status:result.cached?200:201,headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
