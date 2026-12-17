# EXQ-129 · Full-topic and gap-focused practice

**Review draft · December 17, 2026 · Aric Sydow**

Based on ExplainQuest `development` at `ba22b7e`. Proposed server contract for EXQ-130 through EXQ-133. Rodney and Dustin have not reviewed this draft yet.

## What the score means

A student explains a while loop. They correctly describe when it runs but miss how it stops. The original score stays at **50% for the full topic**. If they explain the missing concept correctly on a second try, the new result is **100% on one selected gap**. The second attempt does not reassess the other concept or replace the original score.

| Mode | Criteria assessed | Source | Meaning of 100% |
| --- | --- | --- | --- |
| `full-topic` | All concepts assessed against the topic's reference snapshot | No practice source required | All assessed concepts were correct on this attempt |
| `gap-focused` | Only the selected unresolved criteria in one saved evaluation | Required owned source attempt for this topic | All selected gaps were answered correctly on this attempt |

Scores are advisory coverage signals. Keep the assessed scope visible anywhere a focused score is returned. Never present it as full-topic mastery.

## Proposed boundary

Keep the existing explanation fields and the public `Evaluation` shape. Pass a separate practice descriptor to the server evaluator. The examples below are internal call arguments and results, not HTTP payloads. No route, UI, quest ordering or migration changes belong in this ticket.

- Omitted practice information means full-topic for existing callers and historical rows. Never infer a focused session from a low score, a revision link or a nonempty gaps array.
- Resolve the student from authenticated server context. Read the saved, completed source evaluation by owner, topic and attempt. Do not accept identity, criteria content, statuses, scores or version data from the client.
- EXQ-103 stores ordered `criterionResults` with concept, status and feedback. There is no stable ID in this shape. This draft pairs a source attempt UUID with zero-based positions in its immutable array. Position 1 means the second criterion. Never use a position across different attempts or index into the display-only gaps list.
- Only `partial`, `missing` and `incorrect` qualify. Require a nonempty array of distinct integer positions in range. Reject the entire selection if any item is invalid. Sort ascending after validation. Never silently add all remaining gaps.
- Use the source's reference snapshot and difficulty for focused work. Preserve rubric, prompt and model versions from the source as provenance. Record actual versions for the new evaluation separately. Keep the practice source distinct from `priorAttemptId`, which tracks revisions.
- For EXQ-131, include mode, source and canonical selection in request identity. Reusing a request key for a different scope must conflict. A replay of the same request returns its saved scope. Save a new attempt, leaving original feedback untouched.

## Worked example

The saved topic is “While loops”. The reference says a while loop checks its condition before each iteration, repeats while true and exits when false. If the condition starts false, the body runs zero times. A condition that stays true can keep the loop running indefinitely.

### Full-topic input

```json
{
  "input": {
    "topicId": "11111111-1111-4111-8111-111111111111",
    "requestKey": "22222222-2222-4222-8222-222222222222",
    "explanation": "A while loop checks its condition before every iteration.",
    "difficulty": "beginner",
    "priorAttemptId": null
  },
  "practice": {"mode": "full-topic", "sourceAttemptId": null, "selectedCriterionIndexes": []}
}
```

### Full-topic output

```json
{
  "attemptId": "33333333-3333-4333-8333-333333333333",
  "practice": {"mode": "full-topic", "sourceAttemptId": null, "selectedCriterionIndexes": []},
  "evaluation": {
    "strengths": ["You described when the condition is checked."],
    "gaps": ["Explain when the loop exits."],
    "summary": "You covered the condition check but left out the exit rule.",
    "followUpQuestion": "What happens when the condition becomes false?",
    "needsMoreContext": false,
    "matchScore": 50
  }
}
```

For this fixture, the server saves the following ordered criteria as part of the EXQ-103 metadata. The saved record also carries the actual rubric, prompt and model versions.

```json
[
  {"concept":"Condition check","status":"correct","feedback":"You described when the condition is checked."},
  {"concept":"Loop termination","status":"missing","feedback":"Explain when the loop exits."}
]
```

### Gap-focused input

```json
{
  "input": {
    "topicId": "11111111-1111-4111-8111-111111111111",
    "requestKey": "44444444-4444-4444-8444-444444444444",
    "explanation": "The loop exits when its condition becomes false.",
    "difficulty": "beginner",
    "priorAttemptId": null
  },
  "practice": {
    "mode": "gap-focused",
    "sourceAttemptId": "33333333-3333-4333-8333-333333333333",
    "selectedCriterionIndexes": [1]
  }
}
```

### Gap-focused output

```json
{
  "attemptId": "55555555-5555-4555-8555-555555555555",
  "practice": {
    "mode": "gap-focused",
    "sourceAttemptId": "33333333-3333-4333-8333-333333333333",
    "selectedCriterionIndexes": [1]
  },
  "evaluation": {
    "strengths": ["You explained that a false condition ends the loop."],
    "gaps": [],
    "summary": "You covered the selected gap about loop termination.",
    "followUpQuestion": "Can you give an example of a condition that eventually becomes false?",
    "needsMoreContext": false,
    "matchScore": 100
  }
}
```

## Scoring and handled outcomes

Reuse the equal-weight scoring in [concept-scoring.ts](../src/lib/concept-scoring.ts). A correct answer earns 1, a partial answer 0.5, and a missing or incorrect answer 0. Round 100 times earned credit divided by the number of assessed criteria to the nearest integer. Require exactly one provider result per selected criterion before scoring. Never divide by zero.

| Condition | Proposed result | Student action |
| --- | --- | --- |
| Source missing, incomplete, inaccessible or from another topic | `source-unavailable` without revealing ownership. No grade. | Choose an available attempt for this topic. |
| Source flagged for insufficient context or reference snapshot inadequate | `needsMoreContext: true`, `matchScore: null`. Skip grading. | Add sufficient notes and complete a new full-topic attempt. |
| No saved criteria, legacy unversioned data without usable criteria or unusable metadata | `criteria-unavailable`. No grade. | Run full-topic practice to generate a usable source. |
| Valid source with all criteria correct | `no-remaining-gaps`. No grade. | Try full-topic practice or another topic. |
| Empty, duplicate, unknown, out-of-range or already correct selection when gaps exist | `invalid-selection`. No grade. | Select only unresolved criteria from this attempt. |
| Provider adds, drops, substitutes or duplicates selected concepts | `invalid-assessment`. No grade. | Handle through the existing failure and retry flow. |

Check ownership before revealing any source detail. Check context before interpreting an empty criteria list. Do not turn a handled outcome into 0%, 100% or an automatic full-topic evaluation. A valid assessed answer missing every selected concept can earn 0%.

## Team decisions required

| Reviewer | Decision to record | Status | Decision, date and evidence |
| --- | --- | --- | --- |
| Rodney | Confirm immutable source positions, snapshot availability, ownership checks and request identity. | Pending | — |
| Dustin | Confirm the separate practice descriptor, display label “100% on 1 selected gap” and handling of unscored results. | Pending | — |

Record changes or approval from each reviewer before closing EXQ-129. Keep scope separate from any future changes to XP eligibility or mastery calculations.

## Implementation references

- [EXQ-103 handoff](EXQ-103-VERIFICATION.md) and [persistence schema](../src/lib/evaluation-persistence.ts)
- [Explanation and evaluation schemas](../src/lib/validation.ts)
- [Existing submission and retry flow](../src/lib/submission.ts)
