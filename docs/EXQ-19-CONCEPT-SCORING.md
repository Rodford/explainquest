# EXQ-19 concept scoring iteration

The first two live benchmark reports are retained unchanged. The second report reached 80% preliminary label detection but failed four score consistency cases. This iteration uses a structured concept list and computes the numerical score in TypeScript; it does not change the 15 benchmark fixtures or expected labels.

The model supplies one distinct concept with a correct, partial, missing or incorrect status and feedback. Equal weight, half-credit for partial. A partially demonstrated concept appears only in gaps, with acknowledged correct content in its feedback. No model-generated matchScore is accepted. The public response remains strengths, gaps, summary, followUpQuestion, matchScore, needsMoreContext. Insufficient context returns null and no assessed concepts. The database NOT NULL constraint and frontend handling still need coordination before deployment.

Limitations: one model call still selects and assesses concepts; TypeScript cannot verify semantic equivalence or factual correctness. Duplicate checks are lexical only. The new implementation does not guarantee benchmark consistency. Run the opt-in smoke before paying for another 45 evaluations. The original benchmark scorer and human review rules remain unchanged. Do not use fixture answers in the production evaluator.

Commands: npm.cmd run typecheck; npm.cmd run test:unit. Set RUN_EXQ19_SMOKE=1 only for tests/evaluation-smoke.live.test.ts; remove it afterward. Full benchmark uses RUN_EXQ19_BENCHMARK=1 as before. Record actual test output and review outcomes, not hypothetical results.
