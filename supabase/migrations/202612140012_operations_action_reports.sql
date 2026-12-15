-- Migration 012: Operations Actions Report table, task/call enums, indexes, permissions, and strict RLS

DO $$ BEGIN
  CREATE TYPE public.action_task_type AS ENUM (
    'call',
    'live_session',
    'workout',
    'weekend_activity',
    'unit_test'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.call_subtype AS ENUM (
    'conversation',
    'dictation'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.action_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Paris')::date,
  task_type public.action_task_type NOT NULL,
  call_subtype public.call_subtype,
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  teacher_name_snapshot text NOT NULL DEFAULT '',
  learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  participant_label text NOT NULL CHECK (char_length(trim(participant_label)) >= 1),
  cefr_level public.cefr_level,
  topic_comment text NOT NULL DEFAULT '',
  grammar_score numeric(4,2) CHECK (grammar_score IS NULL OR (grammar_score >= 0 AND grammar_score <= 5)),
  lexical_score numeric(4,2) CHECK (lexical_score IS NULL OR (lexical_score >= 0 AND lexical_score <= 5)),
  pronunciation_score numeric(4,2) CHECK (pronunciation_score IS NULL OR (pronunciation_score >= 0 AND pronunciation_score <= 5)),
  fluency_score numeric(4,2) CHECK (fluency_score IS NULL OR (fluency_score >= 0 AND fluency_score <= 5)),
  total_score numeric(5,2) CHECK (total_score IS NULL OR (total_score >= 0 AND total_score <= 50)),
  max_score numeric(5,2) CHECK (max_score IS NULL OR max_score IN (10, 20, 50)),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS action_reports_action_date_idx ON public.action_reports (action_date DESC);
CREATE INDEX IF NOT EXISTS action_reports_teacher_id_idx ON public.action_reports (teacher_id);
CREATE INDEX IF NOT EXISTS action_reports_learner_id_idx ON public.action_reports (learner_id);
CREATE INDEX IF NOT EXISTS action_reports_task_type_idx ON public.action_reports (task_type);
CREATE INDEX IF NOT EXISTS action_reports_cefr_level_idx ON public.action_reports (cefr_level);

DROP TRIGGER IF EXISTS set_action_reports_updated_at ON public.action_reports;
CREATE TRIGGER set_action_reports_updated_at
  BEFORE UPDATE ON public.action_reports
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Add operations:read and operations:write to default ops role permissions
CREATE OR REPLACE FUNCTION private.has_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT CASE
        WHEN p.role = 'admin'::public.user_role THEN true
        WHEN p.role = 'ops'::public.user_role THEN
          CASE
            WHEN p.permissions IS NULL THEN p_permission = ANY(ARRAY[
              'learners:read',
              'learners:write',
              'learners:export',
              'teachers:read',
              'teachers:write',
              'operations:read',
              'operations:write',
              'plans:read',
              'dashboard:read'
            ])
            ELSE p_permission = ANY(p.permissions)
          END
        ELSE false
      END
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
      LIMIT 1
    ),
    false
  );
$$;

REVOKE EXECUTE ON FUNCTION private.has_permission(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_permission(text) TO authenticated, service_role;

-- Backfill existing ops users with operations:read & operations:write if they manage operations
UPDATE public.profiles
SET permissions = array(
  SELECT DISTINCT unnest(
    permissions || ARRAY['operations:read', 'operations:write']::text[]
  )
)
WHERE role = 'ops'::public.user_role
  AND permissions IS NOT NULL
  AND 'learners:write' = ANY(permissions);

-- Enable strict RLS on public.action_reports
ALTER TABLE public.action_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.action_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.action_reports TO authenticated, service_role;

DROP POLICY IF EXISTS action_reports_select_policy ON public.action_reports;
DROP POLICY IF EXISTS action_reports_insert_policy ON public.action_reports;
DROP POLICY IF EXISTS action_reports_update_policy ON public.action_reports;
DROP POLICY IF EXISTS action_reports_delete_policy ON public.action_reports;

CREATE POLICY action_reports_select_policy
  ON public.action_reports FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR teacher_id = (SELECT private.current_teacher_id())
    OR learner_id = (SELECT private.current_learner_id())
  );

CREATE POLICY action_reports_insert_policy
  ON public.action_reports FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY action_reports_update_policy
  ON public.action_reports FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')))
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY action_reports_delete_policy
  ON public.action_reports FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')));
