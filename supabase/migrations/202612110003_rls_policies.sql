-- Migration 003: Private RLS helper functions and strict Row Level Security policies

-- 1. Private SECURITY DEFINER helpers (never exposed in public API)
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    private.current_user_role() IN ('admin'::public.user_role, 'ops'::public.user_role),
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    private.current_user_role() = 'admin'::public.user_role,
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.current_teacher_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id
  FROM public.teachers t
  WHERE t.profile_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_learner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT l.id
  FROM public.learners l
  WHERE l.profile_id = (SELECT auth.uid())
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION
  private.current_user_role(),
  private.is_staff(),
  private.is_admin(),
  private.current_teacher_id(),
  private.current_learner_id()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  private.current_user_role(),
  private.is_staff(),
  private.is_admin(),
  private.current_teacher_id(),
  private.current_learner_id()
TO authenticated, service_role;

-- 2. Enable RLS on every public table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_events ENABLE ROW LEVEL SECURITY;

-- 3. Policies for public.profiles
CREATE POLICY profiles_select_policy
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY profiles_insert_policy
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY profiles_update_policy
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.is_admin()))
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT private.is_admin()));

CREATE POLICY profiles_delete_policy
  ON public.profiles FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- 4. Policies for public.plans
CREATE POLICY plans_select_policy
  ON public.plans FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY plans_insert_policy
  ON public.plans FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY plans_update_policy
  ON public.plans FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY plans_delete_policy
  ON public.plans FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 5. Policies for public.teachers
CREATE POLICY teachers_select_policy
  ON public.teachers FOR SELECT
  TO authenticated
  USING ((SELECT private.is_staff()) OR profile_id = (SELECT auth.uid()));

CREATE POLICY teachers_insert_policy
  ON public.teachers FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY teachers_update_policy
  ON public.teachers FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY teachers_delete_policy
  ON public.teachers FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 6. Policies for public.teacher_payment_methods
CREATE POLICY teacher_payment_methods_select_policy
  ON public.teacher_payment_methods FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR teacher_id = (SELECT private.current_teacher_id())
  );

CREATE POLICY teacher_payment_methods_insert_policy
  ON public.teacher_payment_methods FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY teacher_payment_methods_update_policy
  ON public.teacher_payment_methods FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY teacher_payment_methods_delete_policy
  ON public.teacher_payment_methods FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 7. Policies for public.learners
CREATE POLICY learners_select_policy
  ON public.learners FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR teacher_id = (SELECT private.current_teacher_id())
    OR profile_id = (SELECT auth.uid())
  );

CREATE POLICY learners_insert_policy
  ON public.learners FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY learners_update_policy
  ON public.learners FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY learners_delete_policy
  ON public.learners FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 8. Policies for public.subscriptions
CREATE POLICY subscriptions_select_policy
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR learner_id = (SELECT private.current_learner_id())
  );

CREATE POLICY subscriptions_insert_policy
  ON public.subscriptions FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY subscriptions_update_policy
  ON public.subscriptions FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY subscriptions_delete_policy
  ON public.subscriptions FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 9. Policies for public.learner_events
CREATE POLICY learner_events_select_policy
  ON public.learner_events FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR learner_id = (SELECT private.current_learner_id())
    OR EXISTS (
      SELECT 1
      FROM public.learners l
      WHERE l.id = learner_events.learner_id
        AND l.teacher_id = (SELECT private.current_teacher_id())
    )
  );

CREATE POLICY learner_events_insert_policy
  ON public.learner_events FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_staff())
    OR (
      type IN ('note'::public.learner_event_type, 'level_change'::public.learner_event_type)
      AND EXISTS (
        SELECT 1
        FROM public.learners l
        WHERE l.id = learner_events.learner_id
          AND l.teacher_id = (SELECT private.current_teacher_id())
      )
    )
  );

CREATE POLICY learner_events_update_policy
  ON public.learner_events FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY learner_events_delete_policy
  ON public.learner_events FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));
