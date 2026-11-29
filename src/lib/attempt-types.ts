export interface SavedEvaluation {
 strengths:string[];gaps:string[];feedback_text:string;follow_up_question:string;
 match_score:number;needs_more_context:boolean;rubric_version:string;criterion_results:unknown[];
}
export interface SavedAttempt {
 id:string;topic_id:string;topic_title_snapshot:string;explanation_text:string;
 difficulty:'beginner'|'intermediate';prior_attempt_id:string|null;
 status:'pending'|'processing'|'failed'|'completed';created_at:string;evaluation:SavedEvaluation|null;
}
export interface Comparison {
 original:SavedAttempt;revised:SavedAttempt;
 diff:{prefix:string;removed:string;added:string;suffix:string};
 scoreDelta:number|null;scoresComparable:boolean;
}
