import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import { POST } from "../src/app/api/evaluate/route";
import { evaluateExplanation } from "../src/lib/evaluate";
import { ZodError } from "zod";

// Mock the AI runner to avoid using API credits.
vi.mock("../src/lib/evaluate", () => ({
  evaluateExplanation: vi.fn(),
}));

const validInput = {
  topic: "Object-Oriented Programming",
  referenceNotes:
    "Object-oriented programming organizes code using classes and objects. Classes define properties and behaviors. Inheritance allows code reuse. Encapsulation protects data. Polymorphism supports different behaviors, and abstraction hides unnecessary implementation details.",
  explanation: "Inheritance allows classes to reuse code.",
};

const sampleResult = {
  strengths: ["Correctly explains inheritance."],
  gaps: ["Missing encapsulation and abstraction."],
  matchScore: 40,
  summary: "Demonstrates partial understanding.",
  followUpQuestion: "What is encapsulation?",
  needsMoreContext: false,
};

// Create a simulated HTTP request.
function createRequest(body: unknown) {
  return new Request("http://localhost:3000/api/evaluate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.mocked(evaluateExplanation).mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("AI Evaluation API Route", () => {
  it("returns a successful evaluation", async () => {
    vi.mocked(evaluateExplanation).mockResolvedValueOnce(
      sampleResult
    );

    const response = await POST(createRequest(validInput));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(sampleResult);
    expect(evaluateExplanation).toHaveBeenCalledWith(validInput);
  });

  it("rejects invalid evaluation input", async () => {
    const response = await POST(
      createRequest({
        topic: "",
        explanation: "",
      })
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid evaluation input.",
    });

    expect(evaluateExplanation).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const request = new Request(
      "http://localhost:3000/api/evaluate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: "{invalid json",
      }
    );

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(evaluateExplanation).not.toHaveBeenCalled();
  });

  it("handles AI service failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(evaluateExplanation).mockRejectedValueOnce(
      new Error("AI service unavailable")
    );

    const response = await POST(createRequest(validInput));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Failed to evaluate explanation.",
    });
  });

  it("handles Zod validation failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(evaluateExplanation).mockRejectedValueOnce(
      new ZodError([])
    );

    const response = await POST(createRequest(validInput));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Failed to evaluate explanation.",
    });
  });
});

describe("AI playground security", () => {
  it.each(["production", "test"])(
    "blocks the standalone evaluator in %s mode",
    async (environment) => {
      vi.stubEnv("NODE_ENV", environment);

      const response = await POST(
        createRequest(validInput)
      );

      expect(response.status).toBe(404);
      expect(evaluateExplanation).not.toHaveBeenCalled();
    }
  );
});