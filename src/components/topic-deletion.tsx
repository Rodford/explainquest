'use client';
import {useRef,useState} from 'react';
export interface DeletionPreview {
 id:string;title:string;notes:number;attempts:number;evaluations:number;
 openQuests:number;completedQuests:number;retainedXp:number;
}
export default function TopicDeletion({load,remove,onDeleted,demo=false}:{
 load:()=>Promise<DeletionPreview>;remove:(title:string)=>Promise<unknown>;
 onDeleted:()=>void;demo?:boolean;
}){
 const [preview,setPreview]=useState<DeletionPreview|null>(null);
 const [typed,setTyped]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=useRef(false);
 async function inspect(){
  if(active.current)return;active.current=true;setBusy(true);setError('');
  try{setPreview(await load());setTyped('');}
  catch(e){setError(e instanceof Error?e.message:'Could not load deletion details.');}
  finally{active.current=false;setBusy(false);}
 }
 async function confirm(){
  if(active.current||!preview||typed!==preview.title)return;
  active.current=true;setBusy(true);setError('');
  try{await remove(preview.title);onDeleted();}
  catch(e){setError(e instanceof Error?e.message:'Could not confirm deletion. Reload to check the current topic status.');setPreview(null);setTyped('');}
  finally{active.current=false;setBusy(false);}
 }
 return <section className="eq-card" aria-label="Topic deletion" aria-busy={busy}>
  <h2>Delete study topic</h2>
  {error&&<p role="alert">{error}</p>}
  {!preview?<><p>Review what will be removed before you decide.</p><button disabled={busy} onClick={()=>void inspect()}>Review topic deletion</button></>:<>
   <h3>Delete “{preview.title}”?</h3>
   {demo&&<p>Sample preview only. No account records will be deleted.</p>}
   <p>This permanently removes this topic and all its notes, explanations, revisions, and feedback. This cannot be undone.</p>
   <ul><li>{preview.notes} note record(s), {preview.attempts} attempt(s), and {preview.evaluations} feedback record(s) will be removed.</li>
    <li>{preview.openQuests} open quest(s) will be cancelled.</li>
    <li>{preview.completedQuests} completed quest(s) and {preview.retainedXp} earned XP will remain. Completion dates, total XP, and study progress stay unchanged.</li></ul>
   <p>Counts reflect this preview. Any additional study records saved for this topic before deletion will also be removed.</p>
   <label>Type the topic name exactly to confirm<input value={typed} onChange={e=>setTyped(e.target.value)} disabled={busy} autoComplete="off" maxLength={200}/></label>
   <div className="eq-actions"><button disabled={busy} onClick={()=>{setPreview(null);setTyped('');setError('');}}>Cancel — keep topic</button>
    <button disabled={busy||typed!==preview.title} onClick={()=>void confirm()}>{busy?'Deleting…':'Permanently delete topic'}</button></div>
  </>}
 </section>;
}
