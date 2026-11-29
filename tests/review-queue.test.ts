import {beforeEach,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({authenticate:vi.fn(),rpc:vi.fn()}));
vi.mock('@/lib/supabase.server',()=>({authenticate:mocks.authenticate}));
import {GET} from '../src/app/api/review-queue/route';
import {HttpError} from '../src/lib/http';
const request=()=>new Request('http://localhost/api/review-queue');
beforeEach(()=>{vi.resetAllMocks();mocks.authenticate.mockResolvedValue({client:{rpc:mocks.rpc}});});
it('rejects unsigned requests before querying records',async()=>{
  mocks.authenticate.mockRejectedValue(new HttpError(401,'Sign in required.'));
  const response=await GET(request());expect(response.status).toBe(401);expect(mocks.rpc).not.toHaveBeenCalled();
});
it('returns caller-scoped results without caching',async()=>{
  const rows=[{topic_id:'fixture',has_low_score:true,is_stale:false,latest_score:69}];
  mocks.rpc.mockResolvedValue({data:rows,error:null});
  const response=await GET(request());expect(response.status).toBe(200);expect(await response.json()).toEqual(rows);
  expect(mocks.rpc).toHaveBeenCalledWith('get_review_queue');
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
});
it('returns an empty array when nothing needs review',async()=>{
  mocks.rpc.mockResolvedValue({data:[],error:null});
  expect(await (await GET(request())).json()).toEqual([]);
});
it('does not expose internal database errors',async()=>{
  mocks.rpc.mockResolvedValue({data:null,error:{message:'private database detail'}});
  const response=await GET(request());expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('private database detail');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
});
