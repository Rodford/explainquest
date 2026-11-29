import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {HttpError} from './http';
export const deletionConfirmation=z.strictObject({
 confirm:z.literal(true),
 expectedTitle:z.string().min(1).max(200),
});
export async function topicDeletion(client:SupabaseClient,userId:string,topicId:string,expectedTitle?:string){
 const {data,error}=await client.rpc(expectedTitle===undefined?'topic_deletion_preview':'delete_topic_confirmed',{
  p_user_id:userId,p_topic_id:topicId,...(expectedTitle===undefined?{}:{p_expected_title:expectedTitle}),
 });
 if(error){
  if(error.code==='PT404')throw new HttpError(404,'Topic not found.');
  if(error.code==='PT409')throw new HttpError(409,'Topic name changed. Reload the deletion details before confirming.');
  throw new HttpError(503,'Could not complete this request. Reload to check the current topic status before trying again.');
 }
 return data;
}
