import { describe, it, expect, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { benchmarkCases } from "./fixtures/ai/benchmark-cases";
import { evaluationSchema, type Evaluation } from "../src/lib/validation";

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
};

describe.skipIf(!enabled)("EXQ-19 production AI benchmark", () => {
  it("captures 15 fixed cases across three live runs", async () => {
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
    const { evaluate } = await import("../src/lib/evaluator.server");

    const startedAt = new Date().toISOString();
    const stamp = startedAt.replace(/[:.]/g, "-");
    const folder = join("docs", "ai-benchmark", stamp);
    mkdirSync(folder, { recursive: true });
    const report = {
      startedAt,
      finishedAt: null as string | null,
      model: env.OPENAI_MODEL,
      configuration: {
        evaluator: "src/lib/evaluator.server.ts",
        api: "OpenAI Responses API",
        store: false,
        strictStructuredOutput: true,
        temperature: env.OPENAI_MODEL === "gpt-6-luna" ? null : 0,
reasoningEffort: env.OPENAI_MODEL === "gpt-6-luna" ? "low" : null,
        scoring: "TypeScript concept coverage v1",
        scoringSha256: sha256("src/lib/concept-scoring.ts"),
        runs,
        promptSha256: sha256("src/lib/evaluation-prompt.ts"),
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
          const result = await evaluate(
            {
              topicId: randomUUID(), requestKey: randomUUID(),
              explanation: c.explanation, difficulty: c.difficulty,
              priorAttemptId: null,
            },
            { topic: c.topic, notes: c.referenceNotes, priorExplanation: null },
            { beforeRetry: async () => {} },
          );
          const { persistence: _persistence, ...publicResult } = result;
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
    expect(failures.map(o => `${o.run}/${o.caseId}: ${o.error ?? "unexpected insufficient context"}`)).toEqual([]);
  }, 45 * 60 * 1000);
});
