// Only explicit rate-limit / unavailable responses are automatically retried.
// Network timeouts have an ambiguous outcome and require deliberate user recovery.
export async function providerRequest(
 url:string,init:RequestInit,hooks:{beforeRetry:()=>Promise<void>},
 dependencies:{fetch:typeof fetch;sleep:(ms:number,signal?:AbortSignal|null)=>Promise<void>;random:()=>number;now:()=>number}={
  fetch:(...args)=>fetch(...args),sleep:abortableSleep,random:Math.random,now:Date.now,
 },
){
 for(let retry=0;;retry++){
  init.signal?.throwIfAborted();
  const response=await dependencies.fetch(url,init);
  if(response.ok||retry===2)return response;
  let eligible=response.status===503;
  if(response.status===429){
   const body=await response.clone().json().catch(()=>null);
   eligible=body?.error?.code==='rate_limit_exceeded';
  }
  if(!eligible)return response;
  const header=response.headers.get('Retry-After');
  const seconds=header===null?NaN:Number(header);
  const requested=header===null?0:Number.isFinite(seconds)?Math.max(0,seconds*1000):Math.max(0,Date.parse(header)-dependencies.now());
  const delay=Math.max(500*2**retry+Math.floor(dependencies.random()*250),Number.isFinite(requested)?requested:0);
  // Do not retry earlier than the provider permits or keep a web request open indefinitely.
  if(delay>4000)return response;
  await response.body?.cancel();
  await dependencies.sleep(delay,init.signal);
  init.signal?.throwIfAborted();
  await hooks.beforeRetry();
 }
}
async function abortableSleep(ms:number,signal?:AbortSignal|null){
 signal?.throwIfAborted();
 await new Promise<void>((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(signal?.reason??new Error('Aborted'));};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
  signal?.addEventListener('abort',abort,{once:true});
 });
}
