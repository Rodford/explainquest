'use client';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {createClient,type Session} from '@supabase/supabase-js';
import {publicEnv} from '@/lib/env.public';
import {sampleAttempts} from '@/lib/attempt-demo';
import {compareText} from '@/lib/text-diff';
import type {SavedAttempt,Comparison} from '@/lib/attempt-types';
import {Feedback,AttemptComparison} from './attempt-feedback';
import './attempt-workspace.css';
import TopicDeletion from './topic-deletion';

class RequestFailure extends Error {constructor(message:string,public status:number,public seconds=0){super(message);}}
export default function AttemptWorkspace({demo=false}:{demo?:boolean}){
 const client=useMemo(()=>!demo&&publicEnv.supabaseUrl&&publicEnv.supabaseAnonKey?createClient(publicEnv.supabaseUrl,publicEnv.supabaseAnonKey):null,[demo]);
 const [session,setSession]=useState<Session|null>(null),[authReady,setAuthReady]=useState(demo);
 const [items,setItems]=useState<SavedAttempt[]>(demo?sampleAttempts:[]),[selected,setSelected]=useState<SavedAttempt|null>(demo?sampleAttempts[0]:null);
 const [comparison,setComparison]=useState<Comparison|null>(null),[compareId,setCompareId]=useState('');
 const [nextOffset,setNextOffset]=useState<number|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [editing,setEditing]=useState(false),[text,setText]=useState(''),[difficulty,setDifficulty]=useState<'beginner'|'intermediate'>('beginner');
 const [until,setUntil]=useState(0),[clock,setClock]=useState(Date.now());
 const identity=useRef<string|null>(null);
 const active=useRef(false),epoch=useRef(0),revisionKey=useRef<{payload:string;key:string}|null>(null),retryKeys=useRef(new Map<string,string>());
 const remaining=Math.max(0,Math.ceil((until-clock)/1000));

 useEffect(()=>{
  if(!client){setAuthReady(true);return;}
  let mounted=true;
  client.auth.getSession().then(({data})=>{if(mounted){setSession(data.session);setAuthReady(true);}}).catch(()=>{if(mounted){setMessage('Could not restore your session. Sign in again.');setAuthReady(true);}});
  const {data}=client.auth.onAuthStateChange((_event,s)=>{
   if(!mounted)return;
   if(identity.current!==(s?.user.id??null)){epoch.current++;setItems([]);setSelected(null);setComparison(null);setEditing(false);setCompareId('');setNextOffset(null);retryKeys.current.clear();revisionKey.current=null;}
   identity.current=s?.user.id??null;setSession(s);setAuthReady(true);
  });
  return ()=>{mounted=false;data.subscription.unsubscribe();epoch.current++;};
 },[client]);
 useEffect(()=>{if(!until)return;const timer=setInterval(()=>setClock(Date.now()),1000);return ()=>clearInterval(timer);},[until]);
 async function api(path:string,body?:unknown,method=body===undefined?'GET':'POST'){
  const generation=epoch.current;
  const {data}=await client!.auth.getSession();
  if(!data.session)throw new RequestFailure('Your session expired. Sign in again.',401);
  const response=await fetch(path,{method,cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const result=await response.json();
  if(generation!==epoch.current)throw new Error('Session changed. Refresh your history.');
  if(!response.ok)throw new RequestFailure(result.error??'The request could not be completed.',response.status,Number(result.retryAfterSeconds)||0);
  return result;
 }
 async function run(action:()=>Promise<void>){
  if(active.current)return;
  active.current=true;setBusy(true);setMessage('');
  try{await action();}catch(e){
   if(e instanceof RequestFailure&&e.status===429){setClock(Date.now());setUntil(Date.now()+e.seconds*1000);}
   setMessage(e instanceof Error?e.message:'Something went wrong. Your saved work is still available.');
  }finally{active.current=false;setBusy(false);}
 }
 async function loadHistory(offset=0){
  if(demo)return;
  const data=await api('/api/attempts/history?limit=20&offset='+offset);
  setItems(prev=>offset?[...prev,...data.items.filter((x:SavedAttempt)=>!prev.some(p=>p.id===x.id))]:data.items);setNextOffset(data.nextOffset);
 }
 useEffect(()=>{if(session?.user.id)void run(()=>loadHistory());},[session?.user.id]); // Load once per identity, not every token refresh.
 async function open(id:string){
  const data=demo?items.find(a=>a.id===id)!:await api('/api/attempts/'+id);
  setSelected(data);setComparison(null);setEditing(false);setCompareId('');
 }
 async function login(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=new FormData(event.currentTarget);
  await run(async()=>{
   if(!client)throw new Error('The application is not configured yet. You can use the sample preview.');
   const {error}=await client.auth.signInWithPassword({email:String(form.get('email')),password:String(form.get('password'))});
   if(error)throw new Error('Could not sign in. Check your email and password.');
   await loadHistory();
  });
 }
 async function compare(){
  if(!selected||!compareId)return;
  await run(async()=>{
   if(demo){
    const original=items.find(a=>a.id===compareId)!,revised=selected;
    const comparable=Boolean(original.evaluation&&revised.evaluation&&!original.evaluation.needs_more_context&&!revised.evaluation.needs_more_context&&original.evaluation.rubric_version===revised.evaluation.rubric_version);
    setComparison({original,revised,diff:compareText(original.explanation_text,revised.explanation_text),scoresComparable:comparable,scoreDelta:comparable?revised.evaluation!.match_score-original.evaluation!.match_score:null});
   }else setComparison(await api('/api/attempts/'+compareId+'/compare?with='+selected.id));
   setEditing(false);
  });
 }
 async function retry(){
  if(!selected)return;const id=selected.id;
  const key=retryKeys.current.get(id)??crypto.randomUUID();retryKeys.current.set(id,key);
  await run(async()=>{
   if(demo){
    const updated={...selected,status:'completed' as const,evaluation:{...sampleAttempts[1].evaluation!,feedback_text:'Sample recovery only. No AI request was made.',match_score:75}};
    setItems(prev=>prev.map(a=>a.id===id?updated:a));setSelected(updated);setMessage('Sample retry recovered this saved attempt.');
   }else{
    try{await api('/api/attempts/'+id+'/retry',{retryKey:key});retryKeys.current.delete(id);await open(id);await loadHistory();}
    catch(e){if(e instanceof RequestFailure&&e.status===503)retryKeys.current.delete(id);throw e;}
   }
  });
 }
 async function submitRevision(event:FormEvent){
  event.preventDefault();if(!selected||!text.trim())return;
  const original=selected,payload=JSON.stringify({id:original.id,text:text.trim(),difficulty});
  if(revisionKey.current?.payload!==payload)revisionKey.current={payload,key:crypto.randomUUID()};
  const key=revisionKey.current.key;
  await run(async()=>{
   if(demo){
    const updated:SavedAttempt={...original,id:crypto.randomUUID(),prior_attempt_id:original.id,explanation_text:text.trim(),difficulty,status:'completed',created_at:new Date().toISOString(),evaluation:{...sampleAttempts[0].evaluation!,feedback_text:'Sample result only. Your text has not been evaluated by AI.'}};
    setItems(prev=>[updated,...prev]);setSelected(updated);setMessage('Sample revision saved for this preview session.');
   }else{
    const result=await api('/api/attempts/'+original.id+'/revision',{requestKey:key,explanation:text,difficulty});
    await open(result.attemptId);await loadHistory();
   }
   setEditing(false);revisionKey.current=null;setComparison(null);
  });
 }
 const options=items.filter(a=>selected&&a.topic_id===selected.topic_id&&a.id!==selected.id);
 return <main className="eq-workspace">
  <header className="eq-header"><div><a href="/" className="eq-brand">◆ ExplainQuest</a><p>Learn it. Explain it. Master it.</p></div><div className="eq-actions">{demo?<a href="/attempts">Use my account</a>:<a href="/attempts/demo">Sample preview</a>}{session&&<button disabled={busy} onClick={()=>void run(async()=>{const {error}=await client!.auth.signOut();if(error)throw error;})}>Sign out</button>}</div></header>
  {demo&&<aside className="eq-demo"><strong>Sample preview</strong> · All records and feedback are simulated. Changes last only until this page reloads. No AI calls or account data.</aside>}
  <div className="eq-title"><p className="eq-eyebrow">YOUR LEARNING JOURNEY</p><h1>Explain. Reflect. Improve.</h1><p>Revisit your thinking, find the missing idea, and try again.</p></div>
  {message&&<p role="alert" className="eq-message">{message}</p>}
  {remaining>0&&<p role="status" className="eq-warning">Feedback requests are paused. Try again in {remaining} seconds. Your text stays here.</p>}
  {!authReady?<p role="status">Checking your session…</p>:!demo&&!session?
   <section className="eq-card eq-login"><h2>Sign in to your study history</h2><p>Use your existing ExplainQuest account.</p><form onSubmit={login}><label>Email<input type="email" name="email" autoComplete="username" required/></label><label>Password<input type="password" name="password" autoComplete="current-password" required/></label><button className="eq-primary" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form></section>:
   <div className="eq-layout">
    <aside className="eq-card eq-history"><div className="eq-card-heading"><h2>Attempt history</h2><button disabled={busy} onClick={()=>void run(()=>loadHistory())}>Refresh</button></div>
     {!items.length&&!busy&&<p>No attempts yet. Submit an explanation from your study workspace to start your history.</p>}
     <ol>{items.map(a=><li key={a.id}><button disabled={busy} className={selected?.id===a.id?'eq-attempt selected':'eq-attempt'} onClick={()=>void run(()=>open(a.id))}><strong>{a.topic_title_snapshot}</strong><span>{a.prior_attempt_id?'Revision':'Original'} · {a.status}</span><small>{new Date(a.created_at).toLocaleString()}</small></button></li>)}</ol>
     {nextOffset!==null&&<button disabled={busy} onClick={()=>void run(()=>loadHistory(nextOffset))}>Load older attempts</button>}
    </aside>
    <div className="eq-detail" aria-busy={busy}>{busy&&<p role="status">Working… Your saved explanation is safe.</p>}
     {!selected?<section className="eq-card"><h2>Choose an attempt</h2><p>Open an entry to see its explanation and feedback.</p></section>:<>
      <section className="eq-card"><div className="eq-card-heading"><div><p className="eq-eyebrow">{selected.prior_attempt_id?'LINKED REVISION':'ORIGINAL ATTEMPT'}</p><h2>{selected.topic_title_snapshot}</h2></div><span className="eq-status">{selected.status}</span></div>
       <p className="eq-explanation">{selected.explanation_text}</p>
       <div className="eq-actions"><button className="eq-primary" disabled={busy||selected.status==='processing'||selected.status==='pending'} onClick={()=>{setText(selected.explanation_text);setDifficulty(selected.difficulty);setEditing(true);setComparison(null);}}>Revise explanation</button>
       {selected.status==='failed'&&<button disabled={busy||remaining>0} onClick={()=>void retry()}>Retry evaluation</button>}
       <button disabled={busy} onClick={()=>void run(()=>open(selected.id))}>Refresh feedback</button></div>
      </section>
      {editing?<section className="eq-card"><h2>Revise your explanation</h2><p>Your original attempt stays unchanged.</p><form onSubmit={submitRevision}><label>Difficulty<select value={difficulty} onChange={e=>setDifficulty(e.target.value as 'beginner'|'intermediate')} disabled={busy}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option></select></label><label>Revised explanation<textarea value={text} onChange={e=>setText(e.target.value)} required maxLength={10000} rows={7} disabled={busy}/></label><p>{text.length.toLocaleString()} / 10,000 characters</p><div className="eq-actions"><button className="eq-primary" disabled={busy||remaining>0||!text.trim()}>Submit revision</button><button type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button></div></form></section>:<Feedback attempt={selected}/>}
      {options.length>0&&<section className="eq-card"><h2>See what changed</h2><label>Compare this attempt with<select value={compareId} onChange={e=>setCompareId(e.target.value)} disabled={busy}><option value="">Choose another attempt</option>{options.map(a=><option key={a.id} value={a.id}>{a.prior_attempt_id?'Revision':'Original'} · {new Date(a.created_at).toLocaleString()}</option>)}</select></label><button disabled={busy||!compareId} onClick={()=>void compare()}>Compare attempts</button><small>Choices come from loaded history. Load older attempts to see more.</small></section>}
      {comparison&&<AttemptComparison value={comparison}/>}
      <TopicDeletion key={selected.topic_id} demo={demo} load={async()=>demo?{id:selected.topic_id,title:selected.topic_title_snapshot,notes:1,attempts:items.filter(a=>a.topic_id===selected.topic_id).length,evaluations:items.filter(a=>a.topic_id===selected.topic_id&&a.evaluation).length,openQuests:1,completedQuests:1,retainedXp:50}:await api('/api/topics/'+selected.topic_id)} remove={title=>demo?Promise.resolve():api('/api/topics/'+selected.topic_id,{confirm:true,expectedTitle:title},'DELETE')} onDeleted={()=>{setItems(prev=>prev.filter(a=>a.topic_id!==selected.topic_id));setSelected(null);setComparison(null);setEditing(false);setMessage(demo?'Sample topic removed. Simulated completed quests and XP are retained.':'Topic deleted. Completed quests and earned XP were retained.');}}/>
     </>}
    </div>
   </div>}
 </main>;
}



