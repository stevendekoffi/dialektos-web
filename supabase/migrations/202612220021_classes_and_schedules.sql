-- Migration 021: Classes, weekly class schedules (with per-day teachers & time slots),
-- and optional class assignment on learners and live session attendance sheets.

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  is_individual boolean NOT NULL DEFAULT false,
  individual_learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  cefr_level public.cefr_level NULL,
  sessions_per_week smallint NOT NULL DEFAULT 1 CHECK (sessions_per_week BETWEEN 1 AND 7),
  time_period text NULL CHECK (
    time_period IS NULL OR time_period IN ('daytime', 'afternoon', 'early_evening', 'late_evening')
  ),
  session_time text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS classes_name_lower_unique_idx
  ON public.classes (lower(trim(name)));

CREATE INDEX IF NOT EXISTS classes_active_name_idx
  ON public.classes (is_active, name);

CREATE TABLE IF NOT EXISTS public.class_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, day_of_week)
);

CREATE INDEX IF NOT EXISTS class_schedules_day_idx
  ON public.class_schedules (day_of_week, class_id);

CREATE INDEX IF NOT EXISTS class_schedules_teacher_idx
  ON public.class_schedules (teacher_id, day_of_week)
  WHERE teacher_id IS NOT NULL;

DROP TRIGGER IF EXISTS set_classes_updated_at ON public.classes;
CREATE TRIGGER set_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.learners
  ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS learners_class_id_idx
  ON public.learners (class_id)
  WHERE class_id IS NOT NULL;

ALTER TABLE public.live_session_attendances
  ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS live_session_attendances_class_id_idx
  ON public.live_session_attendances (class_id, session_date DESC)
  WHERE class_id IS NOT NULL;

-- Recreate learners_overview appending class_id and class_name at the end
CREATE OR REPLACE VIEW public.learners_overview
WITH (security_invoker = true)
AS
SELECT
  l.id,
  l.profile_id,
  l.full_name,
  l.email,
  l.phone_country_code,
  l.phone_number,
  l.company_name,
  l.country_code::text AS country_code,
  l.english_level,
  l.status,
  l.teacher_id,
  t.full_name AS teacher_name,
  p.id AS plan_id,
  p.slug AS plan_slug,
  p.name AS plan_name,
  ls.renewal_date,
  CASE
    WHEN l.status = 'churn'::public.learner_status THEN 0
    WHEN l.status = 'paused'::public.learner_status AND l.frozen_days_left IS NOT NULL
      THEN l.frozen_days_left
    ELSE (
      COALESCE(
        CASE
          WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
          THEN ls.pending_completion_due_date
          ELSE NULL
        END,
        ls.renewal_date
      ) - (now() AT TIME ZONE 'Europe/Paris')::date
    )::integer
  END AS days_left,
  ls.pending_completion_fcfa,
  ls.pending_completion_due_date,
  l.enrolled_at,
  l.churned_at,
  l.paused_at,
  l.pause_days,
  l.pause_until,
  l.frozen_days_left,
  l.frozen_second_payment_days_left,
  CASE
    WHEN l.status = 'paused'::public.learner_status AND l.pause_until IS NOT NULL
      THEN (l.pause_until - (now() AT TIME ZONE 'Europe/Paris')::date)::integer
    ELSE NULL
  END AS pause_days_left,
  l.notes,
  l.created_at,
  l.updated_at,
  COALESCE(
    CASE
      WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
      THEN ls.pending_completion_due_date
      ELSE NULL
    END,
    ls.renewal_date
  ) AS next_payment_date,
  CASE
    WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
    THEN 'completion'::text
    ELSE 'renewal'::text
  END AS next_payment_type,
  l.class_id,
  c.name AS class_name
FROM public.learners l
JOIN public.learner_schedules ls
  ON ls.learner_id = l.id
JOIN public.plans p
  ON p.id = ls.plan_id
LEFT JOIN public.teachers t
  ON t.id = l.teacher_id
LEFT JOIN public.classes c
  ON c.id = l.class_id;

GRANT SELECT ON TABLE public.learners_overview TO authenticated, service_role;

-- RLS policies for classes & class_schedules
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS classes_select_policy ON public.classes;
DROP POLICY IF EXISTS classes_insert_policy ON public.classes;
DROP POLICY IF EXISTS classes_update_policy ON public.classes;
DROP POLICY IF EXISTS classes_delete_policy ON public.classes;

CREATE POLICY classes_select_policy
  ON public.classes FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:read'))
    OR (SELECT private.has_permission('teachers:read'))
  );

CREATE POLICY classes_insert_policy
  ON public.classes FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY classes_update_policy
  ON public.classes FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')))
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY classes_delete_policy
  ON public.classes FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')));

DROP POLICY IF EXISTS class_schedules_select_policy ON public.class_schedules;
DROP POLICY IF EXISTS class_schedules_insert_policy ON public.class_schedules;
DROP POLICY IF EXISTS class_schedules_update_policy ON public.class_schedules;
DROP POLICY IF EXISTS class_schedules_delete_policy ON public.class_schedules;

CREATE POLICY class_schedules_select_policy
  ON public.class_schedules FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:read'))
    OR (SELECT private.has_permission('teachers:read'))
  );

CREATE POLICY class_schedules_insert_policy
  ON public.class_schedules FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY class_schedules_update_policy
  ON public.class_schedules FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')))
  WITH CHECK ((SELECT private.has_permission('operations:write')));

CREATE POLICY class_schedules_delete_policy
  ON public.class_schedules FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('operations:write')));

REVOKE ALL ON TABLE public.classes FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.class_schedules FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.classes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.class_schedules TO authenticated, service_role;
