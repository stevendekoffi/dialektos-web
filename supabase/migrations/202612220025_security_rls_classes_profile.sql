-- Migration 025: Allow staff with learners:profile to read classes/schedules metadata on individual learner profiles

DROP POLICY IF EXISTS classes_select_policy ON public.classes;
CREATE POLICY classes_select_policy
  ON public.classes FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:read'))
    OR (SELECT private.has_permission('learners:profile'))
    OR (SELECT private.has_permission('teachers:read'))
  );

DROP POLICY IF EXISTS class_schedules_select_policy ON public.class_schedules;
CREATE POLICY class_schedules_select_policy
  ON public.class_schedules FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('learners:read'))
    OR (SELECT private.has_permission('learners:profile'))
    OR (SELECT private.has_permission('teachers:read'))
  );
