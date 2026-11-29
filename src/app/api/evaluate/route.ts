import { NextResponse } from "next/server";
import { evaluateExplanation } from "../../../lib/evaluate";
import { EvaluationInputSchema } from "../../../lib/evaluation-schema";
import { ZodError } from "zod";

export async function POST(request: Request) {
  // Development-only AI playground.
  // Production evaluations must use /api/attempts.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Not found." },
      { status: 404 }
    );
  }

  const body = await request.json().catch(() => null);

  const result = EvaluationInputSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "Invalid evaluation input." },
      { status: 400 }
    );
  }

  try {
    const evaluation = await evaluateExplanation(result.data);

    return NextResponse.json(evaluation);
  } catch (error) {

    // Log detailed validation errors.
    if (error instanceof ZodError) {
      console.error(
        "Evaluation validation failed:",
        error.issues.map((issue) => ({
          path: issue.path,
          code: issue.code,
          message: issue.message,
        }))
      );
    } else {
      console.error(
        "Evaluation failed:",
        error instanceof Error ? error.name : "Unknown error"
      );
    }

    return NextResponse.json(
      { error: "Failed to evaluate explanation." },
      { status: 500 }
    );
  }
}