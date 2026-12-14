import type { Evaluation } from "@/lib/validation";

// Shared feedback display: strengths, gaps, summary, and the coverage signal for
// one evaluation. Used by the submission workspace (EXQ-14) and the read-only
// attempt history (EXQ-21) so feedback renders identically in both places.
export default function EvaluationResult({ evaluation }: { evaluation: Evaluation }) {
  const question = evaluation.followUpQuestion?.trim() || "No follow-up question was saved for this attempt.";
  return (
    <section className="panel explain-results">
      {evaluation.needsMoreContext ? (
        <>
          <div className="explain-score">Not Assessed</div>
          <div className="context-warning">
            <strong>More context needed.</strong> Add more reference notes for this
            topic, then submit again.
            <p>{question}</p>
          </div>
        </>
      ) : (
        <>
          <h3>Coverage signal</h3>
          <div className="explain-score">{evaluation.matchScore}</div>
          <p className="explain-score-caption">
            Out of 100. A coverage signal, not an academic grade.
          </p>
        </>
      )}

      <h3>Summary</h3>
      <p>{evaluation.summary}</p>

      <h3 className="strength-heading">Strengths</h3>
      <ul>
        {evaluation.strengths.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h3 className="gap-heading">Gaps</h3>
      <ul>
        {evaluation.gaps.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      {!evaluation.needsMoreContext && (
        <>
          <h3>Try next</h3>
          <p>{question}</p>
        </>
      )}
    </section>
  );
}