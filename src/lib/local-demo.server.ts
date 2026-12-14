import 'server-only';
import { buildEvaluation } from './concept-scoring';
import { conceptPersistence } from './evaluation-persistence';

// Offline fixtures for the three local practice topics. The real submission
// pipeline still validates, scores, persists and rewards each saved attempt.
const fixtures = {
  Loops: {
    core: /repeat|iterat/i, detail: /false|terminat|exit/i,
    idea: 'A while loop repeats while its condition is true.',
    example: 'The loop exits when its condition becomes false.',
    question: 'What happens when the loop condition becomes false?',
  },
  Stacks: {
    core: /last.in|lifo|most recent/i, detail: /pop|remov/i,
    idea: 'Stacks use last-in, first-out order.',
    example: 'Popping removes the most recently added item.',
    question: 'If you push A and then B, which item will a pop remove?',
  },
  Queues: {
    core: /first.in|fifo|arrival order/i, detail: /dequeue|serv|remov/i,
    idea: 'Queues use first-in, first-out order.',
    example: 'Dequeue removes the item at the front.',
    question: 'If Ada joins before Sam, who is served first?',
  },
};

export function evaluateLocalDemo(topic: string, explanation: string) {
  if (!Object.hasOwn(fixtures, topic)) throw new Error('Unknown local demo topic');
  const sample = fixtures[topic as keyof typeof fixtures];
  const core = sample.core.test(explanation);
  const detail = sample.detail.test(explanation);
  const assessment = {
    needsMoreContext: false,
    contextIssue: null,
    concepts: [
      { concept: 'Main idea', status: core ? 'correct' : 'missing', feedback: sample.idea },
      { concept: 'Behavior', status: detail ? 'correct' : core ? 'partial' : 'missing',
        feedback: detail ? sample.example : 'Explain what happens next in a concrete example.' },
    ],
    summary: 'Offline practice demo using sample feedback. ' + sample.idea,
    followUpQuestion: !core ? 'How would you describe the main rule in your own words?'
      : !detail ? sample.question : 'Where could you use this idea in a real program?',
  };
  return {
    ...buildEvaluation(assessment),
    persistence: {
      ...conceptPersistence(assessment, 'local-demo'),
      rubricVersion: 'local-demo-v1',
      promptVersion: 'offline-fixtures-v1',
    },
  };
}
