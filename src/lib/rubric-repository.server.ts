import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { admin } from './supabase.server';
import { parseFixedRubric } from './fixed-rubric';
import type { RubricRepository } from './fixed-rubric-pipeline';

const keySchema=z.string().regex(/^[a-f0-9]{64}$/);
// Bind only to a server-verified owner and owned topic, never browser-supplied identity.
export function rubricRepository(userId:string,topicId:string,db:SupabaseClient=admin()):RubricRepository {
 z.uuid().parse(userId);z.uuid().parse(topicId);
 return {
  async get(key){
   keySchema.parse(key);
   const {data,error}=await db.from('evaluation_rubrics').select('rubric')
    .eq('user_id',userId).eq('topic_id',topicId).eq('rubric_key',key).maybeSingle();
   if(error)throw error;
   return data ? parseFixedRubric(data.rubric) : null;
  },
  async putIfAbsent(key,rubric){
   keySchema.parse(key);
   const {data,error}=await db.rpc('put_evaluation_rubric',{
    p_user_id:userId,p_topic_id:topicId,p_key:key,p_rubric:parseFixedRubric(rubric),
   });
   if(error)throw error;
   return parseFixedRubric(data);
  },
 };
}
