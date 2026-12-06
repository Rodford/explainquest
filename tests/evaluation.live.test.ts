import { describe, it, expect } from "vitest";
import { EvaluationResultSchema } from "../src/lib/evaluation-schema";

const referenceNotes =
  "Object-oriented programming organizes software using classes and objects. A class defines the properties and behaviors of an object. Encapsulation protects internal data. Inheritance allows classes to reuse functionality from other classes. Polymorphism allows objects to respond differently to the same operation. Abstraction hides unnecessary implementation details.";

const explanations = [
  "OOP uses classes and objects to organize software.",
  "Inheritance allows classes to reuse code.",
  "Encapsulation protects internal data.",
  "Polymorphism allows objects to behave differently.",
  "Abstraction hides implementation details.",
  "Classes define the properties and behaviors of objects.",
  "Objects are instances of classes.",
  "OOP is used to connect computers to the internet.",
  "Inheritance prevents code reuse.",
  "Encapsulation makes all private data public.",
  "OOP uses classes, objects, inheritance, and encapsulation.",
  "Programming uses variables and functions.",
  "Polymorphism means objects always behave identically.",
  "Abstraction exposes every implementation detail.",
  "Classes and objects help organize and maintain software.",
  "Inheritance and polymorphism support reusable software.",
  "Encapsulation and abstraction reduce complexity.",
  "OOP is a type of computer hardware.",
  "Classes define behavior while objects represent instances.",
  "OOP organizes software using classes and objects, with encapsulation, inheritance, polymorphism, and abstraction.",
];

const runLive = process.env.RUN_LIVE_AI_TESTS === "1";

describe.skipIf(!runLive)("Live AI Evaluation Benchmark", () => {
  it.each(explanations)(
    "Evaluates: %s",
    async (explanation) => {
      const response = await fetch(
        "http://localhost:3000/api/evaluate",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            topic: "Object-Oriented Programming",
            referenceNotes,
            explanation,
          }),
        }
      );

      expect(response.status).toBe(200);

      const data = await response.json();
      const result = EvaluationResultSchema.parse(data);

      expect(result.matchScore).toBeGreaterThanOrEqual(0);
      expect(result.matchScore).toBeLessThanOrEqual(100);
      expect(Array.isArray(result.strengths)).toBe(true);
      expect(Array.isArray(result.gaps)).toBe(true);
      expect(result.summary.length).toBeGreaterThan(0);
      expect(result.followUpQuestion.length).toBeGreaterThan(0);
      expect(result.needsMoreContext).toBe(false);
    },
    60000
  );
});
