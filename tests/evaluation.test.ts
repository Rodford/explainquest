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
    expect(result.matchScore).toBeNull();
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
    expect(result.matchScore).toBeNull();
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
    expect(result.matchScore).toBeNull();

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
  const input = { topic: "Object-Oriented Programming",
    referenceNotes: "Object-oriented programming organizes software using classes and objects. Classes define properties and behaviors. Encapsulation protects internal data. Inheritance allows code reuse. Polymorphism supports different behaviors, and abstraction hides unnecessary implementation details.",
    explanation: "Inheritance allows classes to reuse code." };
  const sample = { needsMoreContext: false, contextIssue: null,
    concepts: [{ concept: "Inheritance", status: "correct", feedback: "Correctly explains inheritance." },
      { concept: "Encapsulation", status: "missing", feedback: "Explain how encapsulation protects data." }],
    summary: "Demonstrates partial understanding.", followUpQuestion: "What is encapsulation?" };
  function mockResponse(output: unknown) {
    const parse = vi.fn().mockResolvedValue({output_parsed: output});
    vi.mocked(getOpenAIClient).mockReturnValueOnce({ responses: {parse} } as unknown as ReturnType<typeof getOpenAIClient>);
    return parse;
  }
  it("processes a valid structured AI response", async () => {
    const parse = mockResponse(sample);
    expect(await evaluateExplanation(input)).toEqual({strengths: [sample.concepts[0]!.feedback], gaps: [sample.concepts[1]!.feedback], matchScore: 50, needsMoreContext: false, summary: sample.summary, followUpQuestion: sample.followUpQuestion});
    expect(parse).toHaveBeenCalledTimes(1);
  });
  it("uses the configured AI model", async () => {
    const parse = mockResponse(sample); await evaluateExplanation(input);
    expect(parse).toHaveBeenCalledWith(expect.objectContaining({model: "gpt-4o-mini", temperature: 0, store: false}));
  });
  it("preserves an empty strengths array", async () => {
    mockResponse({...sample, concepts: [sample.concepts[1]]});
    expect((await evaluateExplanation(input)).strengths).toEqual([]);
  });
  it("preserves an empty gaps array", async () => {
    mockResponse({...sample, concepts: [sample.concepts[0]]});
    expect((await evaluateExplanation(input)).gaps).toEqual([]);
  });
  it.each([150,-10])("rejects a provider-supplied score %s", async (matchScore) => {
    mockResponse({...sample, matchScore}); await expect(evaluateExplanation(input)).rejects.toThrow();
  });
  it("handles missing AI output", async () => {
    mockResponse(null); await expect(evaluateExplanation(input)).rejects.toThrow("No valid evaluation was returned.");
  });
  it("preserves clarification requests", async () => {
    mockResponse({...sample, needsMoreContext: true, contextIssue: "The reference notes require clarification.", concepts: []});
    const result = await evaluateExplanation(input); expect(result.needsMoreContext).toBe(true); expect(result.matchScore).toBeNull();
  });
  it("preserves feedback about contradictory explanations", async () => {
    mockResponse({...sample, concepts: [{concept: "Inheritance", status: "incorrect", feedback: "Inheritance supports code reuse rather than preventing it."}]});
    const result = await evaluateExplanation({...input, explanation: "Inheritance prevents code reuse."});
    expect(result.matchScore).toBe(0); expect(result.gaps[0]).toContain("code reuse");
  });
});
