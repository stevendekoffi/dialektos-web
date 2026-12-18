-- Migration 020: Live Session Attendance sheets & per-learner attendance entries
-- with strict permission-gated RLS policies.

CREATE TABLE IF NOT EXISTS public.live_session_attendances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_date date NOT NULL,
  cefr_level public.cefr_level NOT NULL,
  class_label text NOT NULL DEFAULT '',
  topic text NOT NULL DEFAULT '',
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  teacher_name_snapshot text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.live_session_attendance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.live_session_attendances(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  learner_name_snapshot text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, learner_id)
);

CREATE INDEX IF NOT EXISTS live_session_attendances_date_idx
  ON public.live_session_attendances (session_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS live_session_attendances_level_date_idx
  ON public.live_session_attendances (cefr_level, session_date DESC);

CREATE INDEX IF NOT EXISTS live_session_attendance_entries_session_idx
  ON public.live_session_attendance_entries (session_id);

CREATE INDEX IF NOT EXISTS live_session_attendance_entries_learner_idx
  ON public.live_session_attendance_entries (learner_id, status);

DROP TRIGGER IF EXISTS set_live_session_attendances_updated_at
  ON public.live_session_attendances;

CREATE TRIGGER set_live_session_attendances_updated_at
  BEFORE UPDATE ON public.live_session_attendances
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.live_session_attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_session_attendance_entries ENABLE ROW LEVEL SECURITY;

-- Policies for live_session_attendances
DROP POLICY IF EXISTS live_session_attendances_select_policy ON public.live_session_attendances;
DROP POLICY IF EXISTS live_session_attendances_insert_policy ON public.live_session_attendances;
DROP POLICY IF EXISTS live_session_attendances_update_policy ON public.live_session_attendances;
DROP POLICY IF EXISTS live_session_attendances_delete_policy ON public.live_session_attendances;

CREATE POLICY live_session_attendances_select_policy
  ON public.live_session_attendances FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:progress_report'))
    OR EXISTS (
      SELECT 1
      FROM public.live_session_attendance_entries e
      WHERE e.session_id = live_session_attendances.id
        AND e.learner_id = (SELECT private.current_learner_id())
    )
  );

CREATE POLICY live_session_attendances_insert_policy
  ON public.live_session_attendances FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY live_session_attendances_update_policy
  ON public.live_session_attendances FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')))
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY live_session_attendances_delete_policy
  ON public.live_session_attendances FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')));

-- Policies for live_session_attendance_entries
DROP POLICY IF EXISTS live_session_attendance_entries_select_policy ON public.live_session_attendance_entries;
DROP POLICY IF EXISTS live_session_attendance_entries_insert_policy ON public.live_session_attendance_entries;
DROP POLICY IF EXISTS live_session_attendance_entries_update_policy ON public.live_session_attendance_entries;
DROP POLICY IF EXISTS live_session_attendance_entries_delete_policy ON public.live_session_attendance_entries;

CREATE POLICY live_session_attendance_entries_select_policy
  ON public.live_session_attendance_entries FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:progress_report'))
    OR learner_id = (SELECT private.current_learner_id())
  );

CREATE POLICY live_session_attendance_entries_insert_policy
  ON public.live_session_attendance_entries FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY live_session_attendance_entries_update_policy
  ON public.live_session_attendance_entries FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')))
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY live_session_attendance_entries_delete_policy
  ON public.live_session_attendance_entries FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')));

REVOKE ALL ON TABLE public.live_session_attendances FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.live_session_attendance_entries FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.live_session_attendances TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.live_session_attendance_entries TO authenticated, service_role;
