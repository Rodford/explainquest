import {beforeEach,it,expect,vi} from 'vitest';
const m=vi.hoisted(()=>({authenticate:vi.fn(),admin:vi.fn(),rpc:vi.fn()}));
vi.mock('@/lib/supabase.server',()=>({authenticate:m.authenticate,admin:m.admin}));
vi.mock('server-only',()=>({}));
vi.mock('@/lib/materials.server',()=>({ownedMaterials:vi.fn()}));
import {GET,DELETE} from '../src/app/api/topics/[id]/route';
import {HttpError} from '../src/lib/http';
const id='11111111-1111-4111-8111-111111111111',context={params:Promise.resolve({id})};
const req=(body:unknown)=>new Request('http://localhost/api/topics/'+id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(()=>{vi.resetAllMocks();m.authenticate.mockResolvedValue({userId:'verified-user'});m.admin.mockReturnValue({rpc:m.rpc});m.rpc.mockResolvedValue({data:{id,title:'Loops',deleted:true},error:null});});
it('preview is read-only and passes authenticated ownership to the database',async()=>{
 const r=await GET(new Request('http://localhost'),context);
 expect(r.status).toBe(200);expect(r.headers.get('Cache-Control')).toBe('private, no-store');
 expect(m.rpc).toHaveBeenCalledWith('topic_deletion_preview',{p_user_id:'verified-user',p_topic_id:id});
});
it('deletion requires explicit confirmation and exact title with no injected owner',async()=>{
 for(const body of [{},{confirm:false,expectedTitle:'Loops'},{confirm:true},{confirm:true,expectedTitle:'Loops',userId:'victim'},{confirm:true,expectedTitle:''}]){
  expect((await DELETE(req(body),context)).status).toBe(400);
 }
 expect(m.rpc).not.toHaveBeenCalled();
 const r=await DELETE(req({confirm:true,expectedTitle:'Loops'}),context);expect(r.status).toBe(200);
 expect(m.rpc).toHaveBeenCalledWith('delete_topic_confirmed',{p_user_id:'verified-user',p_topic_id:id,p_expected_title:'Loops'});
});
it('authentication failure and malformed IDs never reach the privileged client',async()=>{
 expect((await GET(new Request('http://localhost'),{params:Promise.resolve({id:'bad'})})).status).toBe(400);
 m.authenticate.mockRejectedValue(new HttpError(401,'Sign in.'));
 expect((await DELETE(req({confirm:true,expectedTitle:'Loops'}),context)).status).toBe(401);
 expect(m.admin).not.toHaveBeenCalled();
});
it('missing/foreign, stale confirmation and database failures have safe responses',async()=>{
 for(const [code,status] of [['PT404',404],['PT409',409],['XX000',503]]){
  m.rpc.mockResolvedValue({data:null,error:{code,message:'private database details'}});
  const r=await DELETE(req({confirm:true,expectedTitle:'Loops'}),context);expect(r.status).toBe(status);
  expect(await r.text()).not.toContain('private database details');
 }
});