import { persistenceSchema, type EvaluationPersistence } from './evaluation-persistence';
import { HttpError } from './http';
import { evaluationSchema, type Evaluation, type ExplanationInput } from './validation';
export interface Attempt { id: string; status: string; token: string; }
export interface SubmissionStore {
  reserve(userId: string, input: ExplanationInput): Promise<{created: boolean; attempt: Attempt}>;
  context(id: string): Promise<{ topic: string; notes: string; priorExplanation: string | null }>;
  cached(id: string): Promise<Evaluation | null>;
  complete(id: string, evaluation: Evaluation, token: string, persistence?: EvaluationPersistence): Promise<void>;
  fail(id: string, token: string): Promise<void>;
  charge(userId: string): Promise<void>;
  retry(userId: string, attemptId: string, retryKey: string): Promise<{created:boolean;attempt:Attempt;input:ExplanationInput}>;
}
export type Evaluator = (input: ExplanationInput, context: Awaited<ReturnType<SubmissionStore['context']>>, hooks: {beforeRetry:()=>Promise<void>}) => Promise<Evaluation & { persistence?: EvaluationPersistence }>;
export async function submitExplanation(userId: string, input: ExplanationInput, store: SubmissionStore, evaluate: Evaluator) {
  // Only the winner of the database insert can invoke the provider. There is no in-memory lock.
  const reserved = await store.reserve(userId, input);
  if (!reserved.created) {
    const cached = await store.cached(reserved.attempt.id);
    if (cached) return { attemptId: reserved.attempt.id, evaluation: cached, cached: true };
    throw new HttpError(409, 'This request already exists. View the saved attempt; no new AI call was made.');
  }
  return runEvaluation(userId,input,reserved.attempt,store,evaluate);
}
export async function retryEvaluation(userId:string,attemptId:string,retryKey:string,store:SubmissionStore,evaluate:Evaluator){
  const reserved=await store.retry(userId,attemptId,retryKey);
  if(!reserved.created){
    const cached=await store.cached(reserved.attempt.id);
    if(cached)return {attemptId:reserved.attempt.id,evaluation:cached,cached:true};
    throw new HttpError(409,'This retry already exists or evaluation is active. View the saved attempt.');
  }
  return runEvaluation(userId,reserved.input,reserved.attempt,store,evaluate);
}
async function runEvaluation(userId:string,input:ExplanationInput,attempt:Attempt,store:SubmissionStore,evaluate:Evaluator){
  try {
    const context = await store.context(attempt.id);
    const output = await evaluate(input, context,{beforeRetry:()=>store.charge(userId)});
    const { persistence: rawPersistence, ...publicResult } = output;
    const evaluation = evaluationSchema.parse(publicResult);
    const persistence = rawPersistence === undefined ? undefined : persistenceSchema.parse(rawPersistence);
    await store.complete(attempt.id, evaluation,attempt.token,persistence);
    return { attemptId: attempt.id, evaluation, cached: false };
  } catch(e) {
    await store.fail(attempt.id,attempt.token).catch(() => undefined);
    if(e instanceof HttpError && e.status===429)throw e;
    throw new HttpError(503, 'Your explanation is saved, but evaluation is unavailable.');
  }
}
