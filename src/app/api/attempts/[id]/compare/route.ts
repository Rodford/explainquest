import {authenticate} from '@/lib/supabase.server';
import {errorResponse,HttpError} from '@/lib/http';
import {checkedId,readAttempt,compareText} from '@/lib/attempt-history';
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 try{
  const originalId=checkedId((await context.params).id),params=new URL(request.url).searchParams;
  if([...params.keys()].some(k=>k!=='with')||params.getAll('with').length!==1)throw new HttpError(400,'Choose one comparison attempt.');
  const revisedId=checkedId(params.get('with')??'');
  if(originalId===revisedId)throw new HttpError(400,'Choose two different attempts.');
  const {client,userId}=await authenticate(request);
  const [original,revised]=await Promise.all([readAttempt(client,userId,originalId),readAttempt(client,userId,revisedId)]);
  if(original.topic_id!==revised.topic_id)throw new HttpError(400,'Choose attempts from the same topic.');
  const comparable=original.status==='completed'&&revised.status==='completed'&&original.evaluation&&revised.evaluation&&!original.evaluation.needs_more_context&&!revised.evaluation.needs_more_context&&original.evaluation.rubric_version===revised.evaluation.rubric_version;
  return Response.json({original,revised,diff:compareText(original.explanation_text,revised.explanation_text),
   scoreDelta:comparable?revised.evaluation!.match_score-original.evaluation!.match_score:null,
   scoresComparable:Boolean(comparable)},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return errorResponse(e);}
}
