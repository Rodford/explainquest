import { describe, it, expect } from 'vitest';
import { buildEvaluation } from '../src/lib/concept-scoring';
import { evaluationSchema } from '../src/lib/validation';
const base = {needsMoreContext:false, contextIssue:null, summary:'Feedback.', followUpQuestion:'What next?'};
const make = (statuses: string[]) => ({...base, concepts: statuses.map((status,i)=>({concept:`Concept ${i}`, status, feedback:`Feedback ${i}`}))});
describe('Deterministic coverage arithmetic', () => {
  it.each([
    {statuses:['correct','correct','correct'],score:100},
    {statuses:['correct','missing','incorrect'],score:33},
    {statuses:['correct','partial','missing'],score:50},
    {statuses:['incorrect','missing','incorrect'],score:0},
    {statuses:['partial'],score:50},
    {statuses:['correct','correct','missing'],score:67},
  ])('calculates $score from $statuses', ({statuses,score}) => {
    const result = buildEvaluation(make(statuses)); expect(result.matchScore).toBe(score);
    expect(result.strengths).toHaveLength(statuses.filter(s=>s==='correct').length);
    expect(result.gaps).toHaveLength(statuses.filter(s=>s!=='correct').length);
    expect(buildEvaluation(make(statuses))).toEqual(result);
  });
  it('rejects duplicate concepts',()=>{
    const data=make(['correct','missing']); data.concepts[1]!.concept='  CONCEPT   0 ';
    expect(()=>buildEvaluation(data)).toThrow('Blank or duplicate concept assessment');
  });
  it('rejects missing concepts with sufficient context',()=>expect(()=>buildEvaluation(make([]))).toThrow());
  it('rejects context issue with sufficient context',()=>expect(()=>buildEvaluation({...make(['correct']),contextIssue:'Conflict'})).toThrow());
  it('accepts insufficient context with no concepts',()=>{
    expect(buildEvaluation({...make([]),needsMoreContext:true,contextIssue:'Missing notes'}).matchScore).toBeNull();
  });
  it('rejects insufficient context with concepts',()=>expect(()=>buildEvaluation({...make(['correct']),needsMoreContext:true,contextIssue:'Conflict'})).toThrow());
});
describe('Public score contract stays unchanged',()=>{
  const result=buildEvaluation(make(['correct']));
  it.each([0,100])('accepts numeric boundary %s',matchScore=>expect(evaluationSchema.safeParse({...result,matchScore}).success).toBe(true));
  it.each([-1,101,'80',undefined,null])('rejects invalid sufficient-context score %s',matchScore=>expect(evaluationSchema.safeParse({...result,matchScore}).success).toBe(false));
  it.each([0,50,100,undefined])('rejects invalid insufficient-context score %s',matchScore=>expect(evaluationSchema.safeParse({...result,needsMoreContext:true,matchScore}).success).toBe(false));
  it('accepts a null insufficient-context score',()=>expect(evaluationSchema.safeParse({...result,needsMoreContext:true,matchScore:null}).success).toBe(true));
});
