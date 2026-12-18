-- Migration 019: Add learners:progress_report permission support on action_reports RLS
-- and composite index for fast individual learner progress report queries.

CREATE INDEX IF NOT EXISTS action_reports_learner_date_idx
  ON public.action_reports (learner_id, action_date DESC)
  WHERE learner_id IS NOT NULL;

DROP POLICY IF EXISTS action_reports_select_policy ON public.action_reports;

CREATE POLICY action_reports_select_policy
  ON public.action_reports FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:progress_report'))
    OR teacher_id = (SELECT private.current_teacher_id())
    OR learner_id = (SELECT private.current_learner_id())
  );
