import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {HttpError} from './http';
export const attemptIdSchema=z.uuid();
export const historyQuerySchema=z.strictObject({
 topicId:z.uuid().optional(),limit:z.coerce.number().int().min(1).max(50).default(20),
 offset:z.coerce.number().int().min(0).max(10000).default(0),
});
export function checkedId(value:string){const r=attemptIdSchema.safeParse(value);if(!r.success)throw new HttpError(400,'Invalid attempt ID.');return r.data;}
const evaluationFields='id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,criterion_results,rubric_version,prompt_version,model_identifier,created_at';
const fields='id,topic_id,explanation_text,difficulty,prior_attempt_id,topic_title_snapshot,status,created_at,updated_at';
export async function readAttempt(client:SupabaseClient,userId:string,id:string){
 const {data,error}=await client.from('attempts').select(fields).eq('user_id',userId).eq('id',id).maybeSingle();
 if(error)throw error;if(!data)throw new HttpError(404,'Attempt not found.');
 const feedback=await client.from('evaluations').select(evaluationFields).eq('user_id',userId).eq('attempt_id',id).maybeSingle();
 if(feedback.error)throw feedback.error;
 return {...data,evaluation:feedback.data};
}
export async function readHistory(client:SupabaseClient,userId:string,query:z.infer<typeof historyQuerySchema>){
 let builder=client.from('attempts').select('id,topic_id,topic_title_snapshot,difficulty,prior_attempt_id,status,created_at').eq('user_id',userId);
 if(query.topicId)builder=builder.eq('topic_id',query.topicId);
 const {data,error}=await builder.order('created_at',{ascending:false}).order('id',{ascending:false}).range(query.offset,query.offset+query.limit);
 if(error)throw error;
 const rows=data??[],hasMore=rows.length>query.limit;
 return {items:rows.slice(0,query.limit),nextOffset:hasMore?query.offset+query.limit:null};
}
export {compareText} from './text-diff';
