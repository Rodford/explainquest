import { describe, it, expect, vi } from "vitest";
import { evaluateExplanation, countWords } from "../src/lib/evaluate";
import { EvaluationResultSchema } from "../src/lib/evaluation-schema";
import { getOpenAIClient } from "../src/lib/openai";

// Prevent automated unit tests from contacting OpenAI.
vi.mock("../src/lib/openai", () => ({
  getOpenAIClient: vi.fn(),
  OPENAI_MODEL: "gpt-4o-mini",
}));

describe("Reference Note Validation", () => {
  it("counts empty notes correctly", () => {
    expect(countWords("")).toBe(0);
  });

  it("counts words correctly", () => {
    expect(countWords("Classes organize application code")).toBe(4);
  });

  it("ignores extra whitespace", () => {
    expect(countWords("  classes   and   objects  ")).toBe(3);
  });
});

describe("AI Evaluation Edge Cases", () => {
  it("handles missing reference notes", async () => {
    const result = await evaluateExplanation({
      topic: "Object-Oriented Programming",
      referenceNotes: "",
      explanation: "OOP uses classes and objects.",
    });

    expect(result.needsMoreContext).toBe(true);
    expect(result.matchScore).toBe(0);
    expect(result.followUpQuestion).toContain("reference notes");
    expect(EvaluationResultSchema.safeParse(result).success).toBe(true);
  });

  it("handles sparse reference notes", async () => {
    const result = await evaluateExplanation({
      topic: "Object-Oriented Programming",
      referenceNotes: "OOP uses classes.",
      explanation: "Classes organize code.",
    });

    expect(result.needsMoreContext).toBe(true);
    expect(result.matchScore).toBe(0);
  });

  it("handles whitespace-only reference notes", async () => {
    const result = await evaluateExplanation({
      topic: "Programming",
      referenceNotes: "     ",
      explanation: "Programming involves writing code.",
    });

    expect(result.needsMoreContext).toBe(true);
  });

  it("handles reference notes containing exactly 29 words", async () => {
    const result = await evaluateExplanation({
      topic: "Programming",
      referenceNotes: Array(29).fill("word").join(" "),
      explanation: "Programming involves writing instructions.",
    });

    expect(result.needsMoreContext).toBe(true);
  });

  it("does not fabricate feedback when context is insufficient", async () => {
    vi.clearAllMocks();

    const result = await evaluateExplanation({
      topic: "Computer Science",
      referenceNotes: "Computers process information.",
      explanation: "Computers use magic to process information.",
    });

    expect(result.needsMoreContext).toBe(true);
    expect(result.matchScore).toBe(0);

    expect(result.strengths).toEqual([
      "An explanation was submitted for evaluation.",
    ]);

    expect(result.gaps).toEqual([
      "There are not enough reference notes to assess understanding.",
    ]);

    expect(getOpenAIClient).not.toHaveBeenCalled();
  });

  it("rejects an empty student explanation", async () => {
    await expect(
      evaluateExplanation({
        topic: "Programming",
        referenceNotes: "",
        explanation: "",
      })
    ).rejects.toThrow();
  });

  it("rejects an empty topic name", async () => {
    await expect(
      evaluateExplanation({
        topic: "",
        referenceNotes: "",
        explanation: "Classes organize code.",
      })
    ).rejects.toThrow();
  });
});

describe("Structured AI Response Processing", () => {
  const referenceNotes =
    "Object-oriented programming organizes software using classes and objects. Classes define properties and behaviors. Encapsulation protects internal data. Inheritance allows code reuse. Polymorphism supports different behaviors, and abstraction hides unnecessary implementation details.";

  const input = {
    topic: "Object-Oriented Programming",
    referenceNotes,
    explanation: "Inheritance allows classes to reuse code.",
  };

  const sampleResponse = {
    strengths: ["Correctly explains inheritance."],
    gaps: ["Missing encapsulation and polymorphism."],
    matchScore: 40,
    summary: "Demonstrates partial understanding.",
    followUpQuestion: "What is encapsulation?",
    needsMoreContext: false,
  };

  // Simulate an OpenAI response without using API credits.
  function mockResponse(output: unknown) {
    const parse = vi.fn().mockResolvedValue({
      output_parsed: output,
    });

    vi.mocked(getOpenAIClient).mockReturnValueOnce({
      responses: { parse },
    } as unknown as ReturnType<typeof getOpenAIClient>);

    return parse;
  }

  it("processes a valid structured AI response", async () => {
    const parse = mockResponse(sampleResponse);

    const result = await evaluateExplanation(input);

    expect(result).toEqual(sampleResponse);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("uses the configured AI model", async () => {
    const parse = mockResponse(sampleResponse);

    await evaluateExplanation(input);

    expect(parse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-4o-mini",
        store: false,
      })
    );
  });

  it("handles an empty strengths array", async () => {
    mockResponse({
      ...sampleResponse,
      strengths: [],
    });

    const result = await evaluateExplanation(input);

    expect(result.strengths).toEqual([
      "No significant strengths identified yet.",
    ]);
  });

  it("handles an empty gaps array", async () => {
    mockResponse({
      ...sampleResponse,
      gaps: [],
      matchScore: 100,
    });

    const result = await evaluateExplanation(input);

    expect(result.gaps).toEqual([
      "No significant gaps identified.",
    ]);
  });

  it("rejects scores greater than 100", async () => {
    mockResponse({
      ...sampleResponse,
      matchScore: 150,
    });

    await expect(
      evaluateExplanation(input)
    ).rejects.toThrow();
  });

  it("rejects negative scores", async () => {
    mockResponse({
      ...sampleResponse,
      matchScore: -10,
    });

    await expect(
      evaluateExplanation(input)
    ).rejects.toThrow();
  });

  it("handles missing AI output", async () => {
    mockResponse(null);

    await expect(
      evaluateExplanation(input)
    ).rejects.toThrow("No valid evaluation was returned.");
  });

  it("preserves clarification requests", async () => {
    mockResponse({
      ...sampleResponse,
      needsMoreContext: true,
      matchScore: 0,
      summary: "The reference notes require clarification.",
    });

    const result = await evaluateExplanation(input);

    expect(result.needsMoreContext).toBe(true);
  });

  it("preserves feedback about contradictory explanations", async () => {
    mockResponse({
      ...sampleResponse,
      matchScore: 10,
      strengths: [],
      gaps: [
        "Inheritance supports code reuse rather than preventing it.",
      ],
    });

    const result = await evaluateExplanation({
      ...input,
      explanation: "Inheritance prevents code reuse.",
    });

    expect(result.matchScore).toBe(10);
    expect(result.gaps[0]).toContain("code reuse");
  });
});