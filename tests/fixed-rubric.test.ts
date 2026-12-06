import { describe, expect, it } from 'vitest';
import { buildFixedEvaluation, buildUnassessedRubricEvaluation, createFixedRubric, parseFixedRubric } from '../src/lib/fixed-rubric';

const source = {
  needsMoreContext: false, contextIssue: null, clarificationQuestion: null,
  concepts: ['Concept A', 'Concept B', 'Concept C'],
};
const rubric = createFixedRubric(source);
const answer = {
  assessments: [
    { id: 1, status: 'correct', feedback: 'Demonstrates A.' },
    { id: 2, status: 'missing', feedback: 'Explain B.' },
    { id: 3, status: 'incorrect', feedback: 'Correct C.' },
  ],
  summary: 'Feedback.', followUpQuestion: 'What is B?',
};
const insufficient = {
  needsMoreContext: true, contextIssue: 'Notes contradict each other.',
  clarificationQuestion: 'Which statement is intended?', concepts: [],
};

describe('Fixed rubric validation', () => {
  it('assigns IDs locally and preserves the rubric through a JSON round trip', () => {
    expect(rubric.concepts.map(item => item.id)).toEqual([1, 2, 3]);
    expect(parseFixedRubric(JSON.parse(JSON.stringify(rubric)))).toEqual(rubric);
  });
  it('rejects duplicate concept text after normalization', () => {
    expect(() => createFixedRubric({...source, concepts: ['Concept A', '  CONCEPT   A ']})).toThrow();
  });
  it('rejects an empty sufficient rubric', () => {
    expect(() => createFixedRubric({...source, concepts: []})).toThrow();
  });
  it('rejects a rubric with unexpected or duplicate stored IDs', () => {
    expect(() => parseFixedRubric({...rubric, concepts: [rubric.concepts[0], rubric.concepts[0]]})).toThrow();
  });
  it('rejects an insufficient rubric containing concepts', () => {
    expect(() => createFixedRubric({...insufficient, concepts: ['A']})).toThrow();
  });
  it('returns null for a validated insufficient rubric', () => {
    const result = buildUnassessedRubricEvaluation(createFixedRubric(insufficient));
    expect(result.matchScore).toBeNull();
    expect(result.needsMoreContext).toBe(true);
  });
});

describe('Fixed rubric assessment', () => {
  it('scores one correct out of three at 33 percent', () => {
    const result = buildFixedEvaluation(rubric, answer);
    expect(result.matchScore).toBe(33);
    expect(result.strengths).toEqual(['Demonstrates A.']);
    expect(result.gaps).toEqual(['Explain B.', 'Correct C.']);
  });
  it('preserves score and feedback order when model assessments are reordered', () => {
    expect(buildFixedEvaluation(rubric, {...answer, assessments: [...answer.assessments].reverse()}))
      .toEqual(buildFixedEvaluation(rubric, answer));
  });
  it('rejects a missing ID', () => {
    expect(() => buildFixedEvaluation(rubric, {...answer, assessments: answer.assessments.slice(0, 2)})).toThrow();
  });
  it('rejects a duplicate ID', () => {
    expect(() => buildFixedEvaluation(rubric, {...answer, assessments: [answer.assessments[0], answer.assessments[0], answer.assessments[2]]})).toThrow();
  });
  it('rejects an extra ID', () => {
    expect(() => buildFixedEvaluation(rubric, {...answer, assessments: [...answer.assessments, {id: 4, status: 'correct', feedback: 'Extra'}]})).toThrow();
  });
  it('rejects a replacement ID even if the assessment count is correct', () => {
    expect(() => buildFixedEvaluation(rubric, {...answer, assessments: [...answer.assessments.slice(0, 2), {id: 4, status: 'correct', feedback: 'Extra'}]})).toThrow();
  });
  it('rejects an unsupported status', () => {
    expect(() => buildFixedEvaluation(rubric, {...answer, assessments: answer.assessments.map(a => ({...a, status: 'maybe'}))})).toThrow();
  });
  it('rejects grading a rubric that requires more context', () => {
    expect(() => buildFixedEvaluation(createFixedRubric(insufficient), answer)).toThrow();
  });
});
