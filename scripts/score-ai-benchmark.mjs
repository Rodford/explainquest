import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Usage: node scripts/score-ai-benchmark.mjs docs/ai-benchmark/<timestamp>
const folder = process.argv[2];
if (!folder) {
  console.error("Supply the benchmark results directory.");
  process.exit(1);
}
const read = name => JSON.parse(readFileSync(join(folder, name), "utf8"));
const raw = read("raw-results.json");
const review = read("review.json");
const errors = [];
const rows = [];
const key = (run, id) => `${run}/${id}`;
const isStringArray = a => Array.isArray(a) && a.every(x => typeof x === "string" && x.trim());
const isValid = r => r && isStringArray(r.strengths) && isStringArray(r.gaps) &&
  typeof r.summary === "string" && r.summary.trim() &&
  typeof r.followUpQuestion === "string" && r.followUpQuestion.trim() &&
  typeof r.needsMoreContext === "boolean" &&
  (r.needsMoreContext ? r.matchScore === null :
    Number.isInteger(r.matchScore) && r.matchScore >= 0 && r.matchScore <= 100);

if (raw.fixtures.length !== 15 || new Set(raw.fixtures.map(c => c.id)).size !== 15) {
  errors.push("Expected exactly 15 unique fixtures.");
}
if (raw.observations.length !== 45) errors.push("Expected exactly 45 observations.");
if (!raw.finishedAt) errors.push("Capture did not finish.");
if (!review.reviewedBy?.trim()) errors.push("Reviewer name is required.");
if (review.entries.length !== 45) errors.push("Expected exactly 45 reviewed observations.");
const observed = new Map(raw.observations.map(o => [key(o.run, o.caseId), o]));
const reviewed = new Map(review.entries.map(o => [key(o.run, o.caseId), o]));
if (observed.size !== raw.observations.length) errors.push("Duplicate observations.");
if (reviewed.size !== review.entries.length) errors.push("Duplicate review entries.");
const expectedKeys = new Set(raw.fixtures.flatMap(c => [1, 2, 3].map(run => key(run, c.id))));
for (const k of [...observed.keys(), ...reviewed.keys()]) {
  if (!expectedKeys.has(k)) errors.push(`Unexpected observation or review: ${k}`);
}

function countMatches(actual, expected, k, field) {
  if (!isStringArray(actual)) {
    errors.push(`${k}: ${field} has not been reviewed.`);
    return 0;
  }
  const unique = [...new Set(actual)];
  if (unique.length !== actual.length || unique.some(label => !expected.includes(label))) {
    errors.push(`${k}: ${field} contains a duplicate or unknown expected label.`);
  }
  return unique.filter(label => expected.includes(label)).length;
}

for (const c of raw.fixtures) {
  for (let run = 1; run <= 3; run++) {
    const k = key(run, c.id);
    const o = observed.get(k);
    const r = reviewed.get(k);
    const denominator = c.expectedStrengths.length + c.expectedGaps.length;
    if (!denominator) errors.push(`${k}: empty expected-label denominator.`);
    let matched = 0;
    let score = null;
    let contextStatus = "missing or invalid response";
    const unsupported = r?.unsupportedFeedback;
    const completeReview = r && isStringArray(r.matchedStrengths) &&
      isStringArray(r.matchedGaps) && isStringArray(unsupported);
    if (!completeReview) errors.push(`${k}: review incomplete.`);
    if (!o || o.error || !isValid(o.result)) {
      errors.push(`${k}: ${o?.error ?? "missing/invalid response"}`);
    } else {
      score = o.result.matchScore;
      contextStatus = o.result.needsMoreContext ? "insufficient" : "sufficient";
      if (o.result.needsMoreContext) {
        errors.push(`${k}: unexpected insufficient context.`);
      } else {
        matched = countMatches(r?.matchedStrengths, c.expectedStrengths, k, "matchedStrengths") +
          countMatches(r?.matchedGaps, c.expectedGaps, k, "matchedGaps");
      }
    }
    rows.push({ run, caseId: c.id, matched, expected: denominator, score,
      contextStatus, unsupportedFeedback: unsupported ?? null });
  }
}

const matched = rows.reduce((sum, r) => sum + r.matched, 0);
const expected = rows.reduce((sum, r) => sum + r.expected, 0);
const detectionRate = expected ? matched / expected * 100 : null;
if (!expected || detectionRate < 80) errors.push("Overall detection rate is below 80% or undefined.");
const perRun = [1, 2, 3].map(run => {
  const set = rows.filter(r => r.run === run);
  const m = set.reduce((s, r) => s + r.matched, 0);
  const n = set.reduce((s, r) => s + r.expected, 0);
  return { run, matched: m, expected: n, detectionRate: n ? m / n * 100 : null };
});
const consistency = raw.fixtures.map(c => {
  const scores = rows.filter(r => r.caseId === c.id).map(r => r.score);
  const spread = scores.length === 3 && scores.every(s => typeof s === "number")
    ? Math.max(...scores) - Math.min(...scores) : null;
  const pass = spread !== null && spread <= 10;
  if (!pass) errors.push(`${c.id}: score consistency failed or not assessable.`);
  return { caseId: c.id, scores, spread, pass };
});
const unsupportedFeedback = rows.flatMap(r => Array.isArray(r.unsupportedFeedback)
  ? r.unsupportedFeedback.map(feedback => ({ run: r.run, caseId: r.caseId, feedback })) : []);
const result = {
  timestamp: new Date().toISOString(), startedAt: raw.startedAt,
  model: raw.model, configuration: raw.configuration,
  reviewedBy: review.reviewedBy, matched, expected, detectionRate,
  perRun, consistency, rows, unsupportedFeedback, errors, passed: errors.length === 0,
};
writeFileSync(join(folder, "scored-results.json"), JSON.stringify(result, null, 2) + "\n");
console.table(rows.map(({ run, caseId, matched, expected, score, contextStatus }) =>
  ({ run, caseId, matched, expected, score, contextStatus })));
console.table(consistency.map(c => ({ ...c, scores: c.scores.join(", ") })));
console.log(`Detection: ${matched}/${expected} (${detectionRate?.toFixed(2) ?? "N/A"}%)`);
console.log(`Unsupported feedback items for separate review: ${unsupportedFeedback.length}`);
console.log(`Result: ${result.passed ? "PASS" : "FAIL / INCOMPLETE"}`);
if (errors.length) console.error(errors.join("\n"));
process.exitCode = result.passed ? 0 : 1;
