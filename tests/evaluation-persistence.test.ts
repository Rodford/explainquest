import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({from:vi.fn(),rpc:vi.fn(),select:vi.fn(),eq:vi.fn(),maybeSingle:vi.fn()}));
vi.mock('server-only',()=>({}));
vi.mock('@/lib/env.server',()=>({env:{OPENAI_MODEL:'fixture'}}));
vi.mock('@/lib/supabase.server',()=>({admin:()=>({from:mocks.from,rpc:mocks.rpc})}));
import {submissionStore} from '../src/lib/store.server';
import {rubricRepository} from '../src/lib/rubric-repository.server';
const owner='11111111-1111-4111-8111-111111111111',topic='22222222-2222-4222-8222-222222222222',key='a'.repeat(64);
const rubric={needsMoreContext:false,contextIssue:null,clarificationQuestion:null,concepts:[{id:1,concept:'A fact'}]};
beforeEach(()=>{
 vi.resetAllMocks();
 const query={select:mocks.select,eq:mocks.eq,maybeSingle:mocks.maybeSingle};
 mocks.from.mockReturnValue(query);mocks.select.mockReturnValue(query);mocks.eq.mockReturnValue(query);
});
it('cached insufficient-context evaluation reads back null, never zero',async()=>{
 mocks.maybeSingle.mockResolvedValue({data:{strengths:[],gaps:['Missing notes'],feedback_text:'More context',follow_up_question:'More notes?',match_score:null,needs_more_context:true},error:null});
 expect(await submissionStore().cached('attempt')).toMatchObject({matchScore:null,needsMoreContext:true});
});
it('repository scopes every lookup by owner, topic and key and validates readback',async()=>{
 mocks.maybeSingle.mockResolvedValue({data:{rubric},error:null});
 expect(await rubricRepository(owner,topic).get(key)).toEqual(rubric);
 expect(mocks.eq.mock.calls).toEqual([['user_id',owner],['topic_id',topic],['rubric_key',key]]);
 mocks.maybeSingle.mockResolvedValue({data:{rubric:{}},error:null});
 await expect(rubricRepository(owner,topic).get(key)).rejects.toThrow();
});
it('repository uses the atomic RPC and returns the canonical winner',async()=>{
 mocks.rpc.mockResolvedValue({data:rubric,error:null});
 const candidate={...rubric,concepts:[{id:1,concept:'Competing candidate'}]};
 expect(await rubricRepository(owner,topic).putIfAbsent(key,candidate)).toEqual(rubric);
 expect(mocks.rpc).toHaveBeenCalledWith('put_evaluation_rubric',{p_user_id:owner,p_topic_id:topic,p_key:key,p_rubric:candidate});
});
it('invalid rubric or key is rejected before any write',async()=>{
 const repository=rubricRepository(owner,topic);
 await expect(repository.putIfAbsent(key,{...rubric,concepts:[]})).rejects.toThrow();
 await expect(repository.putIfAbsent('invalid-key',rubric)).rejects.toThrow();
 expect(mocks.rpc).not.toHaveBeenCalled();
});
it('database errors propagate rather than pretending a rubric was saved',async()=>{
 mocks.rpc.mockResolvedValue({data:null,error:new Error('Unavailable')});
 await expect(rubricRepository(owner,topic).putIfAbsent(key,rubric)).rejects.toThrow('Unavailable');
});
