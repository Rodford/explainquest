import { z } from "zod";

// Validate information submitted by the student.
export const EvaluationInputSchema = z.object({
  topic: z.string().trim().min(1).max(200),
  referenceNotes: z.string().trim().max(20000).default(""),
  explanation: z.string().trim().min(1).max(10000),
});

// Define the structured AI response.
export const EvaluationOutputSchema = z.object({
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  matchScore: z.number(),
  summary: z.string(),
  followUpQuestion: z.string(),
  needsMoreContext: z.boolean(),
});

// Validate additional evaluation requirements locally.
export const EvaluationResultSchema =
  EvaluationOutputSchema.extend({
    strengths: z.array(z.string().trim().min(1)),
    gaps: z.array(z.string().trim().min(1)),
    matchScore: z.number().min(0).max(100),
    summary: z.string().trim().min(1),
    followUpQuestion: z.string().trim().min(1),
  });

export type EvaluationInput = z.infer<
  typeof EvaluationInputSchema
>;

export type EvaluationResult = z.infer<
  typeof EvaluationResultSchema
>;