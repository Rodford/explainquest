import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({from:vi.fn(),single:vi.fn(),select:vi.fn(),eq:vi.fn()}));
vi.mock('server-only',()=>({}));
vi.mock('@/lib/env.server',()=>({env:{OPENAI_MODEL:'fixture-model'}}));
vi.mock('@/lib/supabase.server',()=>({admin:()=>({from:mocks.from})}));
import {submissionStore} from '../src/lib/store.server';
beforeEach(()=>{
 vi.resetAllMocks();
 const query={select:mocks.select,eq:mocks.eq,single:mocks.single};
 mocks.from.mockReturnValue(query);mocks.select.mockReturnValue(query);mocks.eq.mockReturnValue(query);
});
it('EXQ-101: production context adapter loads saved notes and original explanation for a revision',async()=>{
 mocks.single.mockResolvedValueOnce({data:{topic_title_snapshot:'Loops',reference_notes_snapshot:'Saved notes',prior_attempt_id:'original'},error:null})
  .mockResolvedValueOnce({data:{explanation_text:'Original explanation'},error:null});
 expect(await submissionStore().context('revision')).toEqual({topic:'Loops',notes:'Saved notes',priorExplanation:'Original explanation'});
 expect(mocks.eq.mock.calls).toEqual([['id','revision'],['id','original']]);
 expect(mocks.select.mock.calls).toEqual([['topic_title_snapshot,reference_notes_snapshot,prior_attempt_id'],['explanation_text']]);
});
it('EXQ-101: first submission has no prior explanation lookup',async()=>{
 mocks.single.mockResolvedValue({data:{topic_title_snapshot:'Loops',reference_notes_snapshot:'',prior_attempt_id:null},error:null});
 expect(await submissionStore().context('original')).toEqual({topic:'Loops',notes:'',priorExplanation:null});
 expect(mocks.single).toHaveBeenCalledTimes(1);
});
it('EXQ-101: missing original context fails instead of silently evaluating without it',async()=>{
 const error={code:'PGRST116',message:'Missing original'};
 mocks.single.mockResolvedValueOnce({data:{topic_title_snapshot:'Loops',reference_notes_snapshot:'',prior_attempt_id:'original'},error:null})
  .mockResolvedValueOnce({data:null,error});
 await expect(submissionStore().context('revision')).rejects.toEqual(error);
});
