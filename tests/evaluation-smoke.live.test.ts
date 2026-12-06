import { describe, it, expect, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { benchmarkCases } from './fixtures/ai/benchmark-cases';
vi.mock('server-only',()=>({}));
const enabled=process.env.RUN_EXQ19_SMOKE==='1';
const samples=[['loops-correct',100],['loops-partial',33],['functions-partial',33],['oop-incorrect',0]] as const;
describe.skipIf(!enabled)('EXQ-19 targeted live smoke (four calls, before full benchmark)',()=>{
  it('checks the selected unchanged fixtures',async()=>{
    if(existsSync('.env.local')) process.loadEnvFile('.env.local');
    const {evaluate}=await import('../src/lib/evaluator.server');
    const outcomes=[];
    for(const [id,expected] of samples){
      const c=benchmarkCases.find(x=>x.id===id);
      if(!c) throw new Error(`Missing fixture ${id}`);
      const result=await evaluate({topicId:randomUUID(),requestKey:randomUUID(),explanation:c.explanation,difficulty:c.difficulty,priorAttemptId:null},{topic:c.topic,notes:c.referenceNotes,priorExplanation:null},{beforeRetry:async()=>{}});
      const outcome={id,expected,actual:result.matchScore,needsMoreContext:result.needsMoreContext,strengths:result.strengths,gaps:result.gaps};
      outcomes.push(outcome); console.log(JSON.stringify(outcome,null,2));
    }
    // Diagnostic check: the chosen fixtures have three expected concepts.
    expect(outcomes.filter(o=>o.needsMoreContext||o.actual===null||Math.abs(o.actual-o.expected)>10)).toEqual([]);
  }, 240000);
});
