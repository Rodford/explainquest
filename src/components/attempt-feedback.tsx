import type {SavedAttempt,Comparison} from '@/lib/attempt-types';
export function Feedback({attempt}:{attempt:SavedAttempt}){
 const e=attempt.evaluation;
 if(!e)return <section className="eq-card"><h2>{attempt.status==='failed'?'Feedback unavailable':'Feedback in progress'}</h2><p>Your explanation is saved. {attempt.status==='failed'?'Retry this evaluation when you are ready.':'Refresh to check for a result. An active evaluation will not start twice.'}</p></section>;
 return <section className="eq-card"><div className="eq-card-heading"><h2>Your feedback</h2><span className="eq-score">{e.needs_more_context?'More context needed':e.match_score+'% coverage'}</span></div>
 <p>{e.feedback_text}</p>{e.needs_more_context&&<p className="eq-warning">This result needs more context. Its score is not a reliable measure of coverage.</p>}
 <div className="eq-columns"><div><h3>Strengths</h3>{e.strengths.length?<ul>{e.strengths.map((s,i)=><li key={i}>{s}</li>)}</ul>:<p>No strengths were reported.</p>}</div><div><h3>Gaps to revisit</h3>{e.gaps.length?<ul>{e.gaps.map((s,i)=><li key={i}>{s}</li>)}</ul>:<p>No gaps were reported.</p>}</div></div>
 <div className="eq-question"><h3>Think about this</h3><p>{e.follow_up_question}</p></div><small>AI feedback is advisory. Coverage is not a grade or proof of understanding.</small></section>;
}
export function AttemptComparison({value}:{value:Comparison}){
 const d=value.diff;
 return <section className="eq-card"><h2>Compare attempts</h2><p>{value.original.topic_title_snapshot} · Same topic, two saved explanations</p>
 <div className="eq-columns"><article><h3>Original</h3><p>{value.original.evaluation?.match_score??'—'}% coverage</p><p className="eq-explanation">{d.prefix}{d.removed&&<del>{d.removed}</del>}{d.suffix}</p></article>
 <article><h3>Revised</h3><p>{value.revised.evaluation?.match_score??'—'}% coverage</p><p className="eq-explanation">{d.prefix}{d.added&&<mark>{d.added}</mark>}{d.suffix}</p></article></div>
 <p><strong>{value.scoresComparable?'Coverage change: '+(value.scoreDelta!>0?'+':'')+value.scoreDelta+' percentage points':'These scores are not directly comparable.'}</strong></p>
 <small>Highlighted text was added; struck-through text was removed. Several edits may appear as one changed passage. Scores describe concept coverage, not grades.</small></section>;
}
