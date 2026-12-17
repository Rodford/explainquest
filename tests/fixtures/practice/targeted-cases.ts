// EXQ-133 uses fixed provider classifications. These are separate from EXQ-19.
export const notes = [
  'A while loop tests its condition before each iteration.',
  'Loop termination occurs when the condition becomes false.',
  'An initially false condition skips the body.',
  'A counter update can move the counter toward a stopping value.',
].join(' ');

export const criteria = [
  { concept: 'Condition', status: 'correct', feedback: 'The condition is checked before each pass.' },
  { concept: 'Loop termination', status: 'missing', feedback: 'Explain when the loop ends.' },
  { concept: 'Initially false condition', status: 'incorrect', feedback: 'Check whether the body runs.' },
  { concept: 'Counter update', status: 'partial', feedback: 'Relate the counter to the stopping value.' },
];

export const cases = [
  {
    status: 'correct', score: 100, kind: 'apply-learning',
    answer: 'The loop exits when the condition is false.',
    feedback: 'You explained the exit condition.',
  },
  {
    status: 'partial', score: 50, kind: 'practice-gap',
    answer: 'The condition decides when the loop stops.',
    feedback: 'State which condition value stops the loop.',
  },
  {
    status: 'missing', score: 0, kind: 'practice-gap',
    answer: 'The counter increases by one.',
    feedback: 'Add the exit rule.',
  },
  {
    status: 'incorrect', score: 0, kind: 'practice-gap',
    answer: 'The loop exits whenever the condition is true.',
    feedback: 'Correct the condition value that ends the loop.',
  },
] as const;

export const invalidSelections = [
  { reason: 'empty', indexes: [] },
  { reason: 'duplicate', indexes: [1, 1] },
  { reason: 'out of range', indexes: [4] },
  { reason: 'includes a correct criterion', indexes: [0, 1] },
];
