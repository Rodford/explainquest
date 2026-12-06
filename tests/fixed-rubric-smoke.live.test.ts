import { describe, it, expect, vi } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { benchmarkCases } from './fixtures/ai/benchmark-cases';
import { createFixedRubricPipeline, type RubricRepository } from '../src/lib/fixed-rubric-pipeline';
import type { FixedRubric } from '../src/lib/fixed-rubric';
vi.mock('server-only',()=>({}));
const enabled = process.env.RUN_FIXED_RUBRIC_SMOKE === '1';
describe.skipIf(!enabled)('fixed rubric prototype (four rubrics, eight assessments)',()=>{
  it('reuses the rubric on repeated live assessments of unchanged failing fixtures',async()=>{
    if (existsSync('.env.local')) process.loadEnvFile('.env.local');
    const {env} = await import('../src/lib/env.server');
    const {requestFixedRubric} = await import('../src/lib/fixed-rubric-provider.server');
    // Test-only storage. Production requires durable, access-controlled storage.
    const saved = new Map<string,FixedRubric>();
    const repository: RubricRepository = {
      get: async key => saved.get(key) ?? null,
      putIfAbsent: async (key,rubric) => { if(!saved.has(key)) saved.set(key,rubric); return saved.get(key)!; },
    };
    const pipeline = createFixedRubricPipeline(repository,requestFixedRubric,env.OPENAI_MODEL);
    const targets = {'loops-partial':33,'arrays-correct':100,'functions-partial':33,'conditionals-partial':33} as const;
    const results: Array<{id:string;run:number;ideal:number;score:number|null;key:string;rubric:FixedRubric;evaluation:Awaited<ReturnType<typeof pipeline>>['evaluation']}> = [];
    const folder = join('docs','ai-rubric-smoke',new Date().toISOString().replace(/[:.]/g,'-'));
    mkdirSync(folder,{recursive:true});
    const save = () => writeFileSync(join(folder,'results.json'), JSON.stringify({model:env.OPENAI_MODEL,storage:'test-only map',results},null,2)+'\n');
    for(let run=1;run<=2;run++) {
      for(const [id,ideal] of Object.entries(targets)) {
        const c=benchmarkCases.find(c=>c.id===id)!;
        const result=await pipeline({scope:`smoke/${c.topic}`,topic:c.topic,notes:c.referenceNotes,difficulty:c.difficulty,explanation:c.explanation}, {beforeRetry:async()=>{},beforeAdditionalCall:async()=>{}});
        const row={id,run,ideal,score:result.evaluation.matchScore,key:result.key,rubric:result.rubric,evaluation:result.evaluation};
        results.push(row); save(); console.log(JSON.stringify(row,null,2));
      }
    }
    expect(saved.size).toBe(4);
    const failures = Object.keys(targets).flatMap(id=>{
      const rows=results.filter(r=>r.id===id);
      const scores=rows.map(r=>r.score);
      const spread=scores.every((s):s is number=>s!==null)?Math.max(...scores)-Math.min(...scores):Infinity;
      return spread>10||rows.some(r=>r.score===null||Math.abs(r.score-r.ideal)>10)||rows[0].key!==rows[1].key?[{id,scores,spread}]:[];
    });
    expect(failures).toEqual([]);
  },240000);
});
