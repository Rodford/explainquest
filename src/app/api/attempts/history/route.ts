import {authenticate} from '@/lib/supabase.server';
import {errorResponse,HttpError} from '@/lib/http';
import {historyQuerySchema,readHistory} from '@/lib/attempt-history';
export async function GET(request:Request){
 try{
  const params=new URL(request.url).searchParams;
  if([...params.keys()].some(k=>params.getAll(k).length>1))throw new HttpError(400,'Duplicate query parameters.');
  const parsed=historyQuerySchema.safeParse(Object.fromEntries(params));
  if(!parsed.success)throw new HttpError(400,'Invalid history filters.');
  const {client,userId}=await authenticate(request);
  return Response.json(await readHistory(client,userId,parsed.data),{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
