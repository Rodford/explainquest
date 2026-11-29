import {authenticate} from '@/lib/supabase.server';
import {errorResponse} from '@/lib/http';
import {checkedId,readAttempt} from '@/lib/attempt-history';
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 try{
  const id=checkedId((await context.params).id);
  const {client,userId}=await authenticate(request);
  return Response.json(await readAttempt(client,userId,id),{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
