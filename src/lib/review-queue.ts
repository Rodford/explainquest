// View/RPC response contract. No credentials or server imports: safe for UI use.
export interface ReviewQueueItem {
  topic_id: string;
  user_id: string;
  subject_id: string;
  topic_title: string;
  topic_created_at: string;
  latest_attempt_id: string | null;
  last_attempt_at: string | null;
  evaluated_attempt_id: string | null;
  latest_score: number | null;
  needs_more_context: boolean | null;
  last_activity_at: string;
  has_low_score: boolean;
  is_stale: boolean;
}
