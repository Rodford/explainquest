import {beforeEach,it,expect,vi} from 'vitest';
const m=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('server-only',()=>({}));
vi.mock('@/lib/env.server',()=>({env:{OPENAI_MODEL:'fixture-model'}}));
vi.mock('@/lib/supabase.server',()=>({admin:()=>({rpc:m.rpc})}));
import {submissionStore} from '../src/lib/store.server';
beforeEach(()=>vi.resetAllMocks());
it('passes worker token to completion and failure functions',async()=>{
 m.rpc.mockResolvedValue({error:null});const store=submissionStore();
 const evaluation={strengths:[],gaps:[],summary:'Saved',followUpQuestion:'Next?',matchScore:75,needsMoreContext:false};
 await store.complete('attempt',evaluation,'worker');await store.fail('attempt','worker');
 expect(m.rpc).toHaveBeenNthCalledWith(1,'complete_attempt',{p_attempt_id:'attempt',p_result:evaluation,p_model:'fixture-model',p_token:'worker'});
 expect(m.rpc).toHaveBeenNthCalledWith(2,'fail_evaluation',{p_attempt_id:'attempt',p_token:'worker'});
});
it('maps database limits to safe cooldown responses',async()=>{
 m.rpc.mockResolvedValue({error:{code:'PT429',message:'Daily evaluation limit reached.',details:'120'}});
 await expect(submissionStore().charge('owner')).rejects.toMatchObject({status:429,retryAfterSeconds:120});
});
it('maps retry conflicts and inaccessible records without revealing provider errors',async()=>{
 m.rpc.mockResolvedValueOnce({error:{code:'PT409'}}).mockResolvedValueOnce({error:{code:'23503'}});
 const store=submissionStore();
 await expect(store.retry('owner','attempt','key')).rejects.toMatchObject({status:409});
 await expect(store.retry('owner','attempt','key')).rejects.toMatchObject({status:404});
 expect(m.rpc).toHaveBeenCalledWith('reserve_evaluation_retry',{p_user_id:'owner',p_attempt_id:'attempt',p_retry_key:'key'});
});

it('EXQ-103: forwards server metadata in the atomic completion call',async()=>{
 m.rpc.mockResolvedValue({error:null});
 const evaluation={strengths:[],gaps:[],summary:'Saved',followUpQuestion:'Next?',matchScore:null,needsMoreContext:true};
 const persistence={rubricVersion:'context-v1',promptVersion:'context-prompt-v1',modelIdentifier:'local-context-guard',criterionResults:[]};
 await submissionStore().complete('attempt',evaluation,'worker',persistence);
 expect(m.rpc).toHaveBeenCalledWith('complete_attempt',{p_attempt_id:'attempt',p_result:{...evaluation,persistence},p_model:'local-context-guard',p_token:'worker'});
});
