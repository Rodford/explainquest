import { authenticate } from '@/lib/supabase.server';
import { parseBody, errorResponse, HttpError } from '@/lib/http';
import { subjectSchema,topicSchema,notesSchema } from '@/lib/validation';
export async function POST(request:Request,context:{params:Promise<{resource:string}>}) {
  try {
    const {resource}=await context.params;
    const schema=resource==='subjects'?subjectSchema:resource==='topics'?topicSchema:resource==='reference-notes'?notesSchema:null;
    if(!schema)throw new HttpError(404,'Resource not found.');
    const input = resource==='subjects' ? await parseBody(request,subjectSchema)
      : resource==='topics' ? await parseBody(request,topicSchema)
      : await parseBody(request,notesSchema);
    const {userId,client}=await authenticate(request);
    let operation;
    if('name'in input)operation=client.from('subjects').insert({user_id:userId,name:input.name});
    else if('subjectId'in input)operation=client.from('topics').insert({user_id:userId,subject_id:input.subjectId,title:input.title});
    else operation=client.from('reference_notes').upsert({user_id:userId,topic_id:input.topicId,content:input.content},{onConflict:'topic_id'});
    const {data,error}=await operation.select().single();
    if(error)throw new HttpError(400,'Could not save material. Check its owner and required fields.');
    return Response.json(data,{status:201});
  }catch(e){return errorResponse(e);}
}
