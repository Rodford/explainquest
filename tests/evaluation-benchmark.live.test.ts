import { describe, it, expect, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { benchmarkCases } from "./fixtures/ai/benchmark-cases";
import { evaluationSchema, type Evaluation } from "../src/lib/validation";

import { consistent, digest, noRetry, openRubrics, prepareRubrics, scope } from "./support/exq19-rubrics";
import { FIXED_ASSESSMENT_PROMPT, RUBRIC_PROMPT } from "../src/lib/fixed-rubric";
import { persistenceSchema, type EvaluationPersistence } from "../src/lib/evaluation-persistence";

// Only bypass Next.js's server-only marker in the test process.
// The evaluator, providerRequest, and OpenAI request are NOT mocked.
vi.mock("server-only", () => ({}));

const enabled = process.env.RUN_EXQ19_BENCHMARK === "1";
const runs = 3;
const sha256 = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

type Observation = {
  run: number;
  caseId: string;
  timestamp: string;
  result: Evaluation | null;
  error: string | null;
  persistence?: EvaluationPersistence;
};

describe.skipIf(!enabled)("EXQ-19 production AI benchmark", () => {
  it("prepares a rubric set or captures all 15 cases over three runs", async () => {
    // Check fixture cardinality and reference length before spending credits.
    expect(benchmarkCases).toHaveLength(15);
    expect(new Set(benchmarkCases.map(c => c.id)).size).toBe(15);
    const topics = [...new Set(benchmarkCases.map(c => c.topic))];
    expect(topics).toHaveLength(5);
    for (const topic of topics) {
      const cases = benchmarkCases.filter(c => c.topic === topic);
      expect(cases.map(c => c.classification).sort()).toEqual([
        "correct", "incorrect", "partially-correct",
      ]);
    }
    for (const c of benchmarkCases) {
      expect(c.referenceNotes.trim().split(/\s+/).length).toBeGreaterThanOrEqual(30);
      expect(c.expectedStrengths.length + c.expectedGaps.length).toBeGreaterThan(0);
    }

    // Next normally loads this file. Vitest does not necessarily do so.
    // No key or environment contents are written to the report.
    if (existsSync(".env.local")) process.loadEnvFile(".env.local");
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is missing. Configure your local environment first.");
    }
    const { env } = await import("../src/lib/env.server");
    const mode = process.env.EXQ19_MODE ?? "standard";
    if (!["standard", "prepare", "fixed"].includes(mode)) throw new Error("Unknown EXQ19_MODE");
    const { evaluate, createPinnedEvaluator } = await import("../src/lib/evaluator.server");

    const startedAt = new Date().toISOString();
    const stamp = startedAt.replace(/[:.]/g, "-");
    if (mode === "prepare") {
      const { requestFixedRubric } = await import("../src/lib/fixed-rubric-provider.server");
      const set = await prepareRubrics(benchmarkCases, env.OPENAI_MODEL, requestFixedRubric);
      const dir = join("docs", "ai-rubrics");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, stamp + ".json");
      const text = JSON.stringify(set, null, 2) + "\n";
      writeFileSync(file, text, { flag: "wx" });
      console.log("Preparation only. Review before grading.", file, "SHA-256", digest(text));
      return;
    }
    const pinned = mode === "fixed" ? openRubrics(
      readFileSync(process.env.EXQ19_RUBRIC_FILE ?? "", "utf8"),
      process.env.EXQ19_RUBRIC_SHA256 ?? "", benchmarkCases, env.OPENAI_MODEL,
    ) : null;
    const assess = pinned ? createPinnedEvaluator(scope, pinned.read) : evaluate;
    const parent = join("docs", "ai-benchmark");
    mkdirSync(parent, { recursive: true });
    const folder = join(parent, stamp);
    mkdirSync(folder); // Never reuse a previous capture directory.
    const report = {
      startedAt,
      finishedAt: null as string | null,
      model: env.OPENAI_MODEL,
      configuration: {
        evaluator: "src/lib/evaluator.server.ts",
        mode,
        ...(pinned ? {
          rubricFileSha256: process.env.EXQ19_RUBRIC_SHA256,
          rubricPromptSha256: digest(RUBRIC_PROMPT),
          pipelineSha256: sha256("src/lib/fixed-rubric-pipeline.ts"),
          providerSha256: sha256("src/lib/fixed-rubric-provider.server.ts"),
          rubrics: pinned.manifest,
        } : {}),
        api: "OpenAI Responses API",
        store: false,
        strictStructuredOutput: true,
        temperature: env.OPENAI_MODEL === "gpt-6-luna" ? null : 0,
        reasoningEffort: env.OPENAI_MODEL === "gpt-6-luna" ? "low" : null,
        scoring: "TypeScript concept coverage v1",
        scoringSha256: sha256("src/lib/concept-scoring.ts"),
        runs,
        promptSha256: pinned ? digest(FIXED_ASSESSMENT_PROMPT) : sha256("src/lib/evaluation-prompt.ts"),
        evaluatorSha256: sha256("src/lib/evaluator.server.ts"),
        validationSha256: sha256("src/lib/validation.ts"),
        fixturesSha256: sha256("tests/fixtures/ai/benchmark-cases.ts"),
      },
      fixtures: benchmarkCases,
      observations: [] as Observation[],
    };
    const rawPath = join(folder, "raw-results.json");
    const save = () => writeFileSync(rawPath, JSON.stringify(report, null, 2) + "\n");
    save();

    for (let run = 1; run <= runs; run++) {
      for (const c of benchmarkCases) {
        const observation: Observation = {
          run, caseId: c.id, timestamp: new Date().toISOString(),
          result: null, error: null,
        };
        try {
          const result = await assess(
            {
              topicId: randomUUID(), requestKey: randomUUID(),
              explanation: c.explanation, difficulty: c.difficulty,
              priorAttemptId: null,
            },
            { topic: c.topic, notes: c.referenceNotes, priorExplanation: null },
            { beforeRetry: pinned ? noRetry : async () => {} },
          );
          const { persistence, ...publicResult } = result;
          if (pinned) observation.persistence = persistenceSchema.parse(persistence);
          observation.result = evaluationSchema.parse(publicResult);
        } catch (error) {
          // Record failure without copying headers, credentials, or provider payloads.
          const known = ["Evaluation provider unavailable", "Incomplete evaluation"];
          observation.error = error instanceof Error
            ? (known.includes(error.message) ? error.message : error.name)
            : "Unknown evaluation failure";
        }
        report.observations.push(observation);
        save();
        console.log(`[${report.observations.length}/45] Run ${run} ${c.id}: ${
          observation.error ?? (observation.result?.needsMoreContext
            ? "NOT ASSESSED" : `score ${observation.result?.matchScore}`)
        }`);
      }
    }
    report.finishedAt = new Date().toISOString();
    save();

    const review = {
      reviewedBy: "",
      entries: report.observations.map(o => ({
        run: o.run,
        caseId: o.caseId,
        // Replace null with arrays of the exact expected labels matched by
        // the feedback's meaning, not just its wording. [] means none.
        matchedStrengths: null,
        matchedGaps: null,
        // List unsupported or invented feedback, with an explanation.
        // [] means explicitly reviewed and none found.
        unsupportedFeedback: null,
      })),
    };
    writeFileSync(join(folder, "review.json"), JSON.stringify(review, null, 2) + "\n");
    console.log(`Raw report: ${rawPath}`);
    console.log(`Review template: ${join(folder, "review.json")}`);

    const failures = report.observations.filter(o => o.error ||
      !o.result || o.result.needsMoreContext || o.result.matchScore === null);
    expect(report.observations).toHaveLength(45);
    // All 15 fixtures are intended to contain sufficient context.
    const inconsistent = benchmarkCases.filter(c => {
      const scores = report.observations.filter(o => o.caseId === c.id)
        .map(o => o.result?.matchScore);
      return !consistent(scores);
    });
    expect.soft(inconsistent.map(c => c.id), "Incomplete scores or spread exceeded 10 points").toEqual([]);
    expect(failures.map(o => `${o.run}/${o.caseId}: ${o.error ?? "unexpected insufficient context"}`)).toEqual([]);
  }, 45 * 60 * 1000);
});
