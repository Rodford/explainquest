import { describe, it, expect, expectTypeOf } from 'vitest';
import { z } from 'zod';
import { signUpSchema,signInSchema,recoverySchema,subjectSchema,topicSchema,notesSchema,explanationSchema,
  type SignUpInput,type SignInInput,type RecoveryInput,type SubjectInput,type TopicInput,type NotesInput,type ExplanationInput,type ExplanationFormInput } from '../src/lib/validation';
import { parseBody,errorResponse } from '../src/lib/http';
const id='11111111-1111-4111-8111-111111111111';
const explanation={topicId:id,requestKey:id,explanation:'A loop repeats.',difficulty:'beginner'};
const fixtures=[
  ['signup',signUpSchema,{email:'student@example.com',password:'correct-horse-123'}],
  ['signin',signInSchema,{email:'student@example.com',password:'existing'}],
  ['recovery',recoverySchema,{email:'student@example.com'}],
  ['subject',subjectSchema,{name:'Computer Science'}],
  ['topic',topicSchema,{subjectId:id,title:'Loops'}],
  ['notes',notesSchema,{topicId:id,content:'Condition and repetition'}],
  ['explanation',explanationSchema,explanation],
] as const;
describe('Shared input contracts',()=>{
  for(const [name,schema,valid] of fixtures) {
    it(`${name}: accepts valid input and rejects malformed objects/forged fields`,()=>{
      expect(schema.safeParse(valid).success).toBe(true);
      for(const bad of [null,[],42,'text',{}, {...valid,user_id:id}, {...valid,score:100}, {...valid,__extra:'private'}])
        expect(schema.safeParse(bad).success).toBe(false);
    });
  }
  it('preserves passwords, enforces signup boundaries, permits existing shorter login passwords',()=>{
    for(const size of [12,128]) expect(signUpSchema.safeParse({email:'a@example.com',password:'a'.repeat(size)}).success).toBe(true);
    for(const size of [0,11,129]) expect(signUpSchema.safeParse({email:'a@example.com',password:'a'.repeat(size)}).success).toBe(false);
    expect(signInSchema.parse({email:'a@example.com',password:' a '}).password).toBe(' a ');
    expect(signInSchema.safeParse({email:'bad-email',password:'abc'}).success).toBe(false);
    expect(recoverySchema.safeParse({email:'a@example.com\nBcc:x@example.com'}).success).toBe(false);
  });
  it('trims nonblank titles and enforces the database title boundary',()=>{
    expect(subjectSchema.parse({name:'  CS  '}).name).toBe('CS');
    expect(topicSchema.parse({subjectId:id,title:'  Loops  '}).title).toBe('Loops');
    for(const title of ['', ' \n ', 'x'.repeat(201)]) expect(topicSchema.safeParse({subjectId:id,title}).success).toBe(false);
    expect(topicSchema.safeParse({subjectId:id,title:'x'.repeat(200)}).success).toBe(true);
    expect(topicSchema.safeParse({subjectId:'not-a-uuid',title:'Loops'}).success).toBe(false);
  });
  it('allows clearing notes, preserves formatting and rejects oversized notes',()=>{
    for(const content of ['', '  # Notes\n\n* Loop  ', 'x'.repeat(50000)]) expect(notesSchema.parse({topicId:id,content}).content).toBe(content);
    expect(notesSchema.safeParse({topicId:id,content:'x'.repeat(50001)}).success).toBe(false);
  });
  it('validates explanation length, difficulty and revision IDs without coercion',()=>{
    expect(explanationSchema.parse(explanation).priorAttemptId).toBeNull();
    expect(explanationSchema.parse({...explanation,priorAttemptId:id}).priorAttemptId).toBe(id);
    expect(explanationSchema.parse({...explanation,explanation:'  Answer  '}).explanation).toBe('Answer');
    expect(explanationSchema.safeParse({...explanation,explanation:'x'.repeat(10000),difficulty:'intermediate'}).success).toBe(true);
    for(const change of [{explanation:''},{explanation:'   '},{explanation:'x'.repeat(10001)},{explanation:42},{difficulty:'expert'},{requestKey:'bad'},{topicId:'bad'},{priorAttemptId:'bad'}])
      expect(explanationSchema.safeParse({...explanation,...change}).success).toBe(false);
  });
  it('exports types directly from schemas, including optional form revision input',()=>{
    expectTypeOf<SignUpInput>().toEqualTypeOf<z.infer<typeof signUpSchema>>();
    expectTypeOf<SignInInput>().toEqualTypeOf<z.infer<typeof signInSchema>>();
    expectTypeOf<RecoveryInput>().toEqualTypeOf<z.infer<typeof recoverySchema>>();
    expectTypeOf<SubjectInput>().toEqualTypeOf<z.infer<typeof subjectSchema>>();
    expectTypeOf<TopicInput>().toEqualTypeOf<z.infer<typeof topicSchema>>();
    expectTypeOf<NotesInput>().toEqualTypeOf<z.infer<typeof notesSchema>>();
    expectTypeOf<ExplanationInput['priorAttemptId']>().toEqualTypeOf<string|null>();
    expectTypeOf<ExplanationFormInput['priorAttemptId']>().toEqualTypeOf<string|null|undefined>();
  });
});
describe('JSON request boundary',()=>{
  const request=(body:string,contentType='application/json')=>new Request('http://localhost/test',{method:'POST',headers:{'Content-Type':contentType},body});
  it.each(['{bad','null','[]','"text"',''])('rejects malformed/incorrect JSON: %s',async body=>{
    await expect(parseBody(request(body),subjectSchema)).rejects.toMatchObject({status:400});
  });
  it('rejects wrong content type and missing body',async()=>{
    await expect(parseBody(request('{"name":"CS"}','text/plain'),subjectSchema)).rejects.toMatchObject({status:400});
    await expect(parseBody(new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'}}),subjectSchema)).rejects.toMatchObject({status:400});
  });
  it('rejects invalid UTF-8 rather than silently replacing bytes',async()=>{
    const req=new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'},body:new Uint8Array([123,34,110,97,109,101,34,58,34,255,34,125])});
    await expect(parseBody(req,subjectSchema)).rejects.toMatchObject({status:400});
  });
  it('enforces actual streamed byte length even if Content-Length lies',async()=>{
    let cancelled=false;
    const stream=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(128001));},cancel(){cancelled=true;}});
    const req=new Request('http://localhost',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':'1'},body:stream,duplex:'half'} as RequestInit);
    await expect(parseBody(req,notesSchema)).rejects.toMatchObject({status:400});
    expect(cancelled).toBe(true);
  });
  it('returns useful field errors without echoing passwords or unknown keys',async()=>{
    try {await parseBody(request(JSON.stringify({email:'private-invalid-email',password:'secret',PRIVATE_TOKEN:'secret'})),signUpSchema);throw new Error('Should reject');}
    catch(e){const response=errorResponse(e);expect(response.status).toBe(400);const text=await response.text();expect(text).not.toMatch(/private-invalid-email|secret|PRIVATE_TOKEN/);const body=JSON.parse(text);expect(body.fieldErrors.email).toBeDefined();expect(body.fieldErrors.password).toBeDefined();expect(body.formErrors).toContain('Unexpected fields are not allowed.');}
  });
  it('does not disclose unexpected backend errors',async()=>{
    const response=errorResponse(new Error('sensitive database detail'));
    expect(response.status).toBe(500);expect(await response.text()).not.toContain('sensitive');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
