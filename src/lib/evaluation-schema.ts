
import { z } from "zod";
import {
  evaluationProviderSchema,
  evaluationSchema,
} from "./validation";

// Validate information submitted by the student.
export const EvaluationInputSchema = z.object({
  topic: z.string().trim().min(1).max(200),
  referenceNotes: z.string().trim().max(20000).default(""),
  explanation: z.string().trim().min(1).max(10000),
  difficulty: z.enum(["beginner", "intermediate"]).optional(),
});

// Reuse the shared production evaluation contract.
export const EvaluationOutputSchema =
  evaluationProviderSchema;

export const EvaluationResultSchema =
  evaluationSchema;

export type EvaluationInput = z.infer<
  typeof EvaluationInputSchema
>;

export type EvaluationResult = z.infer<
  typeof EvaluationResultSchema
>;
