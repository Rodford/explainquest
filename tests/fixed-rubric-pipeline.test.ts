import { describe, it, expect, vi } from 'vitest';
import { createFixedRubricPipeline, rubricKey, type RubricRepository, type StructuredRequest, type RubricInput } from '../src/lib/fixed-rubric-pipeline';
import type { FixedRubric } from '../src/lib/fixed-rubric';
const input: RubricInput = { scope: 'owner/topic', topic: 'Example', notes: 'A fact. Another fact.', difficulty: 'beginner', explanation: 'Student answer' };
const generated = { needsMoreContext: false, contextIssue: null, concepts: ['A fact', 'Another fact'], clarificationQuestion: null };
const assessed = { assessments: [{id:1,status:'correct',feedback:'Correct fact'},{id:2,status:'missing',feedback:'Missing second fact'}], summary:'One of two', followUpQuestion:'What is the second fact?' };
function setup() {
  const map = new Map<string, FixedRubric>();
  const repository: RubricRepository = {
    get: async key => map.get(key) ?? null,
    putIfAbsent: async (key, rubric) => { if (!map.has(key)) map.set(key,rubric); return map.get(key)!; },
  };
  const request = vi.fn<StructuredRequest>().mockImplementation(async req => req.name === 'rubric' ? generated : assessed);
  const hooks = { beforeRetry: vi.fn(async () => {}), beforeAdditionalCall: vi.fn(async () => {}) };
  return {map,repository,request,hooks,pipeline:createFixedRubricPipeline(repository,request,'model')};
}
describe('fixed rubric pipeline', () => {
  it('generates without the answer, then assesses the exact saved rubric', async () => {
    const {pipeline,request,hooks} = setup();
    const result = await pipeline(input,hooks);
    expect(request.mock.calls[0][0].input).toEqual({topic:input.topic,referenceNotes:input.notes,difficulty:input.difficulty});
    expect(request.mock.calls[1][0].input).toMatchObject({rubric:result.rubric.concepts,explanation:input.explanation});
    expect(result.evaluation.matchScore).toBe(50);
    expect(hooks.beforeAdditionalCall).toHaveBeenCalledTimes(1);
  });
  it('reuses a saved rubric across answers and pipeline instances', async () => {
    const {pipeline,repository,request,hooks} = setup();
    const first = await pipeline(input,hooks);
    const second = await createFixedRubricPipeline(repository,request,'model')({...input,explanation:'New answer'},hooks);
    expect(second.key).toBe(first.key); expect(second.rubric).toEqual(first.rubric);
    expect(second.generated).toBe(false); expect(request).toHaveBeenCalledTimes(3);
    expect(hooks.beforeAdditionalCall).toHaveBeenCalledTimes(1);
  });
  it('keys scope, notes, topic, difficulty and model independently', () => {
    const base = rubricKey(input,'model');
    for (const changed of [{scope:'other/topic'},{notes:'changed'},{topic:'changed'},{difficulty:'intermediate' as const}]) {
      expect(rubricKey({...input,...changed},'model')).not.toBe(base);
    }
    expect(rubricKey(input,'other-model')).not.toBe(base);
  });
  it('does not call the grader for insufficient context', async () => {
    const {pipeline,request,hooks} = setup();
    request.mockResolvedValueOnce({needsMoreContext:true,contextIssue:'Missing detail',concepts:[],clarificationQuestion:'More notes?'});
    const result = await pipeline(input,hooks);
    expect(result.evaluation.matchScore).toBeNull(); expect(request).toHaveBeenCalledTimes(1);
    expect(hooks.beforeAdditionalCall).not.toHaveBeenCalled();
  });
  it('does not assess if the additional call is denied by quota', async () => {
    const {pipeline,request,hooks} = setup();
    hooks.beforeAdditionalCall.mockRejectedValueOnce(new Error('quota'));
    await expect(pipeline(input,hooks)).rejects.toThrow('quota');
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('rejects an assessment with missing IDs', async () => {
    const {pipeline,request,hooks} = setup();
    request.mockResolvedValueOnce(generated).mockResolvedValueOnce({...assessed,assessments:assessed.assessments.slice(0,1)});
    await expect(pipeline(input,hooks)).rejects.toThrow('Assessment IDs');
  });
  it('uses the canonical rubric if another writer won the insert', async () => {
    const {repository,request,hooks} = setup();
    const canonical: FixedRubric = {...generated, concepts:[{id:1,concept:'Canonical fact'},{id:2,concept:'Canonical second fact'}]};
    repository.putIfAbsent = async () => canonical;
    const result = await createFixedRubricPipeline(repository,request,'model')(input,hooks);
    expect(result.rubric).toEqual(canonical);
    expect(request.mock.calls[1][0].input).toMatchObject({rubric:canonical.concepts});
  });
});
