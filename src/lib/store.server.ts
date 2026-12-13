import 'server-only';
import { admin } from './supabase.server';
import { env } from './env.server';
import { HttpError,RateLimitError } from './http';
import { evaluationSchema } from './validation';
import type { SubmissionStore } from './submission';
function databaseError(error:{code?:string;details?:string;message?:string}):never{
  if(error.code==='PT429'){
    const seconds=Number(error.details);
    throw new RateLimitError(error.message==='Daily evaluation limit reached.'?error.message:'Please wait before requesting more feedback.',Number.isFinite(seconds)&&seconds>0?Math.min(86400,Math.ceil(seconds)):60);
  }
  if(['23505','PT409'].includes(error.code??''))throw new HttpError(409,'This request key was used or an evaluation is already active.');
  if(['23503','42501'].includes(error.code??''))throw new HttpError(404,'Topic or attempt not found.');
  throw error;
}
export function submissionStore(): SubmissionStore {
  const db = admin();
  return {
    async reserve(userId, input) {
      const { data, error } = await db.rpc('reserve_attempt', { p_user_id: userId, p_payload: input });
      if (error) {
        databaseError(error);
      }
      return data;
    },
    async context(id) {
      const {data:a,error} = await db.from('attempts').select('topic_title_snapshot,reference_notes_snapshot,prior_attempt_id').eq('id',id).single();
      if(error) throw error;
      let priorExplanation = null;
      if(a.prior_attempt_id) {
        const {data:p,error:e}=await db.from('attempts').select('explanation_text').eq('id',a.prior_attempt_id).single();
        if(e) throw e; priorExplanation=p.explanation_text;
      }
      return {topic:a.topic_title_snapshot,notes:a.reference_notes_snapshot,priorExplanation};
    },
    async cached(id) {
      const {data,error}=await db.from('evaluations').select('strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context').eq('attempt_id',id).maybeSingle();
      if(error) throw error;
      return data?evaluationSchema.parse({strengths:data.strengths,gaps:data.gaps,summary:data.feedback_text,followUpQuestion:data.follow_up_question,matchScore:data.match_score,needsMoreContext:data.needs_more_context}):null;
    },
    async complete(id,evaluation,token,persistence) {
      const {error}=await db.rpc('complete_attempt',{p_attempt_id:id,p_result:persistence ? {...evaluation,persistence} : evaluation,p_model:persistence?.modelIdentifier ?? env.OPENAI_MODEL,p_token:token});
      if(error) throw error;
    },
    async fail(id,token) {
      const {error}=await db.rpc('fail_evaluation',{p_attempt_id:id,p_token:token});
      if(error) throw error;
    },
    async charge(userId){
      const {error}=await db.rpc('consume_evaluation_quota',{p_user_id:userId});
      if(error)databaseError(error);
    },
    async retry(userId,attemptId,retryKey){
      const {data,error}=await db.rpc('reserve_evaluation_retry',{p_user_id:userId,p_attempt_id:attemptId,p_retry_key:retryKey});
      if(error)databaseError(error);
      return data;
    },
  };
}
