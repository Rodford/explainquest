import { zodTextFormat } from "openai/helpers/zod";
import { getOpenAIClient, OPENAI_MODEL } from "./openai";
import { EVALUATION_PROMPT } from "./evaluation-prompt";

import {
  EvaluationInputSchema,
  EvaluationOutputSchema,
  EvaluationResultSchema,
  type EvaluationInput,
  type EvaluationResult,
} from "./evaluation-schema";

// Count the words available in the reference notes.
export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// Evaluate a student's explanation.
export async function evaluateExplanation(
  input: EvaluationInput
): Promise<EvaluationResult> {
  const validatedInput = EvaluationInputSchema.parse(input);

  // Handle missing or sparse reference notes.
  if (countWords(validatedInput.referenceNotes) < 30) {
    return EvaluationResultSchema.parse({
      strengths: [
        "An explanation was submitted for evaluation.",
      ],
      gaps: [
        "There are not enough reference notes to assess understanding.",
      ],
      matchScore: 0,
      summary:
        "More reference notes are needed before an accurate evaluation can be completed. The score has not been assessed.",
      followUpQuestion:
        "Can you provide more detailed reference notes about this topic?",
      needsMoreContext: true,
    });
  }

  // Connect to OpenAI.
  const client = getOpenAIClient();

  // Request structured educational feedback.
  const response = await client.responses.parse({
    model: OPENAI_MODEL,
    instructions: EVALUATION_PROMPT,
    input: JSON.stringify(validatedInput),
    store: false,
    max_output_tokens: 1500,
    text: {
      format: zodTextFormat(
        EvaluationOutputSchema,
        "evaluation"
      ),
    },
  });

  if (!response.output_parsed) {
    throw new Error("No valid evaluation was returned.");
  }

const evaluation = response.output_parsed;

return EvaluationResultSchema.parse({
  ...evaluation,
  strengths: evaluation.strengths.length > 0
    ? evaluation.strengths
    : ["No significant strengths identified yet."],
  gaps: evaluation.gaps.length > 0
    ? evaluation.gaps
    : ["No significant gaps identified."],
});
}