import {z} from 'zod';
import {authenticate,admin} from '@/lib/supabase.server';
import {parseBody,HttpError,errorResponse} from '@/lib/http';
import {deletionConfirmation,topicDeletion} from '@/lib/topic-deletion';
import {ownedMaterials} from '@/lib/materials.server';
type Context={params:Promise<{id:string}>};
async function topicId(context:Context){
 const id=z.uuid().safeParse((await context.params).id);
 if(!id.success)throw new HttpError(400,'Invalid topic ID.');
 return id.data;
}
export async function GET(request:Request,context:Context){
 try{
  const id=await topicId(context),{userId}=await authenticate(request);
  return Response.json(await topicDeletion(admin(),userId,id),{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
// EXQ-106: update (rename, or move to another subject) via the owned-materials service.
export async function PATCH(request:Request,context:Context){
 try{
  const id=await topicId(context);
  const materials=await ownedMaterials(request);
  const body=await parseBody(request,z.unknown());
  return Response.json(await materials.updateTopic(id,body),{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
export async function DELETE(request:Request,context:Context){
 try{
  const id=await topicId(context),body=await parseBody(request,deletionConfirmation);
  const {userId}=await authenticate(request);
  return Response.json(await topicDeletion(admin(),userId,id,body.expectedTitle),{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}