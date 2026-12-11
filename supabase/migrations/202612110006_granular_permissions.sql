-- Migration 006: Granular per-user permissions on profiles (for ops delegation)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS permissions text[];

-- Extend role guard to also protect the permissions column from non-admin modification
CREATE OR REPLACE FUNCTION private.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_is_admin boolean := false;
BEGIN
  IF (OLD.role IS NOT DISTINCT FROM NEW.role)
     AND (OLD.permissions IS NOT DISTINCT FROM NEW.permissions) THEN
    RETURN NEW;
  END IF;

  IF current_setting('role', true) = 'service_role'
     OR (SELECT auth.role()) = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin') AND (SELECT auth.uid()) IS NULL) THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'admin'::public.user_role
  )
  INTO v_caller_is_admin;

  IF NOT v_caller_is_admin THEN
    RAISE EXCEPTION 'Only administrators can modify user roles or permissions.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- Permission helper checking role + explicit permissions array (NULL = role defaults)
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

-- Enforce granular permissions on plans writes & learners/teachers writes in Postgres RLS
DROP POLICY IF EXISTS plans_insert_policy ON public.plans;
DROP POLICY IF EXISTS plans_update_policy ON public.plans;
DROP POLICY IF EXISTS plans_delete_policy ON public.plans;

CREATE POLICY plans_insert_policy
  ON public.plans FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('plans:write')));

CREATE POLICY plans_update_policy
  ON public.plans FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('plans:write')))
  WITH CHECK ((SELECT private.has_permission('plans:write')));

CREATE POLICY plans_delete_policy
  ON public.plans FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('plans:write')));

DROP POLICY IF EXISTS teachers_insert_policy ON public.teachers;
DROP POLICY IF EXISTS teachers_update_policy ON public.teachers;
DROP POLICY IF EXISTS teachers_delete_policy ON public.teachers;

CREATE POLICY teachers_insert_policy
  ON public.teachers FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('teachers:write')));

CREATE POLICY teachers_update_policy
  ON public.teachers FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('teachers:write')))
  WITH CHECK ((SELECT private.has_permission('teachers:write')));

CREATE POLICY teachers_delete_policy
  ON public.teachers FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('teachers:write')));

DROP POLICY IF EXISTS teacher_payment_methods_insert_policy ON public.teacher_payment_methods;
DROP POLICY IF EXISTS teacher_payment_methods_update_policy ON public.teacher_payment_methods;
DROP POLICY IF EXISTS teacher_payment_methods_delete_policy ON public.teacher_payment_methods;

CREATE POLICY teacher_payment_methods_insert_policy
  ON public.teacher_payment_methods FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('teachers:write')));

CREATE POLICY teacher_payment_methods_update_policy
  ON public.teacher_payment_methods FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('teachers:write')))
  WITH CHECK ((SELECT private.has_permission('teachers:write')));

CREATE POLICY teacher_payment_methods_delete_policy
  ON public.teacher_payment_methods FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('teachers:write')));

DROP POLICY IF EXISTS learners_insert_policy ON public.learners;
DROP POLICY IF EXISTS learners_update_policy ON public.learners;
DROP POLICY IF EXISTS learners_delete_policy ON public.learners;

CREATE POLICY learners_insert_policy
  ON public.learners FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('learners:write')));

CREATE POLICY learners_update_policy
  ON public.learners FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('learners:write')))
  WITH CHECK ((SELECT private.has_permission('learners:write')));

CREATE POLICY learners_delete_policy
  ON public.learners FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('learners:write')));
