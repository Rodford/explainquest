"use client";

import { useState } from "react";
import type { EvaluationResult } from "../../lib/evaluation-schema";

const sampleNotes =
  "Object-oriented programming organizes software using classes and objects. A class defines the properties and behaviors of an object. Encapsulation protects internal data. Inheritance allows classes to reuse functionality from other classes. Polymorphism allows objects to respond differently to the same operation. Abstraction hides unnecessary implementation details.";

export default function AITestPage() {
  const [topic, setTopic] = useState("Object-Oriented Programming");
  const [referenceNotes, setReferenceNotes] = useState(sampleNotes);
  const [explanation, setExplanation] = useState("");
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Send the student's explanation to the AI backend.
  async function handleEvaluate() {
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic,
          referenceNotes,
          explanation,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Evaluation failed.");
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  }

  // Load sample explanations for testing.
  function loadSample(type: string) {
    setTopic("Object-Oriented Programming");
    setReferenceNotes(sampleNotes);
    setResult(null);
    setError("");

    if (type === "correct") {
      setExplanation(
        "Object-oriented programming organizes code using classes and objects. Classes define properties and behaviors. Encapsulation protects internal data, inheritance promotes code reuse, polymorphism allows different behaviors through the same interface, and abstraction hides unnecessary implementation details."
      );
    }

    if (type === "partial") {
      setExplanation(
        "Object-oriented programming uses classes and objects to organize code. Inheritance allows us to reuse code."
      );
    }

    if (type === "incorrect") {
      setExplanation(
        "Object-oriented programming is used to connect computers to the internet."
      );
    }

    if (type === "missing") {
      setReferenceNotes("");
      setExplanation(
        "Object-oriented programming uses classes and objects."
      );
    }

    if (type === "sparse") {
      setReferenceNotes("OOP uses classes and objects.");
      setExplanation("Classes help organize code.");
    }

    if (type === "conflicting") {
      setExplanation(
        "Inheritance prevents classes from reusing code, and encapsulation makes all internal data publicly accessible."
      );
    }
  }

  return (
    <main className="container ai-playground">
      <h1>ExplainQuest</h1>
      <p>Learn it. Explain it. Master it.</p>

      <section className="panel">
        <h2>AI Evaluation Playground</h2>
        <p>Development testing interface for EXQ-83 and EXQ-84.</p>

        <h3>Test Scenarios</h3>

        <div className="sample-buttons">
          <button disabled={loading} onClick={() => loadSample("correct")}>
            Correct
          </button>

          <button disabled={loading} onClick={() => loadSample("partial")}>
            Partial
          </button>

          <button disabled={loading} onClick={() => loadSample("incorrect")}>
            Incorrect
          </button>

          <button disabled={loading} onClick={() => loadSample("missing")}>
            Missing Notes
          </button>

          <button disabled={loading} onClick={() => loadSample("sparse")}>
            Sparse Notes
          </button>

          <button disabled={loading} onClick={() => loadSample("conflicting")}>
            Contradiction
          </button>
        </div>

        <label htmlFor="topic">Topic</label>
        <input
          id="topic"
          value={topic}
          disabled={loading}
          onChange={(e) => setTopic(e.target.value)}
        />

        <label htmlFor="notes">Reference Notes</label>
        <textarea
          id="notes"
          rows={6}
          value={referenceNotes}
          disabled={loading}
          onChange={(e) => setReferenceNotes(e.target.value)}
        />

        <label htmlFor="explanation">Student Explanation</label>
        <textarea
          id="explanation"
          rows={5}
          value={explanation}
          disabled={loading}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder="Explain the topic in your own words..."
        />

        <button
          className="evaluate-button"
          onClick={handleEvaluate}
          disabled={loading || !explanation.trim() || !topic.trim()}
        >
          {loading ? "Evaluating..." : "Evaluate Explanation"}
        </button>

        {error && <p className="error-message">{error}</p>}
      </section>

      {result && (
        <section className="panel">
          <h2>Evaluation Results</h2>

          <div className="score">
            {result.needsMoreContext
              ? "Not Assessed"
              : `${result.matchScore}%`}
          </div>

          <p>Match Score</p>

          {result.needsMoreContext && (
            <div className="context-warning">
              Additional reference notes or clarification are needed.
            </div>
          )}

          <h3>Summary</h3>
          <p>{result.summary}</p>

          <h3 className="strength-heading">Strengths</h3>

            {result.strengths.length > 0 ? (
            <ul>
                {result.strengths.map((strength, index) => (
                <li key={index}>{strength}</li>
                ))}
            </ul>
            ) : (
            <p>No significant strengths identified yet.</p>
            )}

            <h3 className="gap-heading">Areas for Improvement</h3>

            {result.gaps.length > 0 ? (
            <ul>
                {result.gaps.map((gap, index) => (
                <li key={index}>{gap}</li>
                ))}
            </ul>
            ) : (
            <p>No significant gaps identified. Great job!</p>
            )}

          <h3>Follow-Up Question</h3>
          <p>{result.followUpQuestion}</p>

          <details>
            <summary>View Raw JSON Response</summary>
            <pre>{JSON.stringify(result, null, 2)}</pre>
          </details>
        </section>
      )}
    </main>
  );
}