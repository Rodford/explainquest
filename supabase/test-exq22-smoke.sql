-- EXQ-22 supplemental LOCAL database smoke test. Run the entire file as postgres.
-- Complements test-core-hosted.sql; no HTTP, AI, or real-user acceptance claims.
BEGIN;
DO $test$
DECLARE
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  sa uuid; sb uuid; ta uuid; tb uuid; aid uuid;
  request_id uuid := gen_random_uuid();
  rejected boolean := false;
BEGIN
  INSERT INTO auth.users(id) VALUES (ua), (ub);
  INSERT INTO public.subjects(user_id,name) VALUES (ua,'EXQ22 A') RETURNING id INTO sa;
  INSERT INTO public.subjects(user_id,name) VALUES (ub,'EXQ22 B') RETURNING id INTO sb;
  INSERT INTO public.topics(user_id,subject_id,title) VALUES (ua,sa,'Loops') RETURNING id INTO ta;
  INSERT INTO public.topics(user_id,subject_id,title) VALUES (ub,sb,'Loops B') RETURNING id INTO tb;
  INSERT INTO public.reference_notes(user_id,topic_id,content) VALUES (ua,ta,'Stop when the condition becomes false.');
  INSERT INTO public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,reference_notes_snapshot,request_key,request_payload)
  VALUES (ua,ta,'A loop repeats until its condition is false.','beginner','Loops','Stop when the condition becomes false.',request_id,'{}') RETURNING id INTO aid;
  INSERT INTO public.evaluations(user_id,attempt_id,strengths,gaps,feedback_text,follow_up_question,match_score,needs_more_context,rubric_version,criterion_results,model_identifier,prompt_version)
  VALUES (ua,aid,'["Exit condition"]','[]','Exit condition explained.','What happens next?',100,false,'exq22-fixture','[]','fixture','fixture');

  IF NOT EXISTS (
    SELECT 1 FROM public.topics t
    JOIN public.reference_notes n ON n.topic_id=t.id AND n.user_id=t.user_id
    JOIN public.attempts a ON a.topic_id=t.id AND a.user_id=t.user_id
    JOIN public.evaluations e ON e.attempt_id=a.id AND e.user_id=a.user_id
    WHERE t.id=ta AND t.title='Loops'
      AND n.content='Stop when the condition becomes false.'
      AND a.id=aid AND a.request_key=request_id
      AND a.reference_notes_snapshot=n.content
      AND e.feedback_text='Exit condition explained.' AND e.match_score=100
  ) THEN RAISE EXCEPTION 'Saved topic, notes, attempt snapshot/key, or feedback could not be retrieved'; END IF;

  BEGIN
    INSERT INTO public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
    VALUES (ua,ta,'Duplicate','beginner','Loops',request_id,'{}');
  EXCEPTION WHEN unique_violation THEN rejected:=true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Duplicate request key accepted for same user'; END IF;
  INSERT INTO public.attempts(user_id,topic_id,explanation_text,difficulty,topic_title_snapshot,request_key,request_payload)
  VALUES (ub,tb,'Separate user','beginner','Loops B',request_id,'{}');
  IF (SELECT count(*) FROM public.attempts WHERE user_id IN (ua,ub) AND request_key=request_id) <> 2
  THEN RAISE EXCEPTION 'Expected one request-key record per user'; END IF;

  rejected:=false;
  BEGIN
    INSERT INTO public.topics(user_id,subject_id,title) VALUES (ua,gen_random_uuid(),'Missing parent');
  EXCEPTION WHEN foreign_key_violation THEN rejected:=true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Missing parent foreign key accepted'; END IF;
  IF EXISTS (SELECT 1 FROM public.topics WHERE user_id=ua AND title='Missing parent')
  THEN RAISE EXCEPTION 'Rejected insert left a row behind'; END IF;

  UPDATE public.reference_notes SET content='Edited after submission.' WHERE topic_id=ta;
  IF NOT EXISTS (SELECT 1 FROM public.attempts WHERE id=aid AND reference_notes_snapshot='Stop when the condition becomes false.')
  THEN RAISE EXCEPTION 'Editing notes changed saved attempt snapshot'; END IF;
END;
$test$;
ROLLBACK;
-- Any ERROR above means FAIL, even if a client continues to this final SELECT.
SELECT 'PASS' AS status, 'Local database; all fixture writes rolled back' AS scope,
       'Read-back, per-user request uniqueness, missing-parent FK, snapshot preservation' AS checks;
