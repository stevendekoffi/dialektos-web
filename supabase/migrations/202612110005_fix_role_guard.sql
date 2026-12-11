-- Migration 005: Fix guard_profile_role_change() SECURITY DEFINER current_user check
-- Inside a SECURITY DEFINER function owned by postgres, current_user is always 'postgres'.
-- Check PostgREST JWT/role setting and session_user instead so authenticated non-admins
-- cannot bypass the role-change guard.

CREATE OR REPLACE FUNCTION private.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_is_admin boolean := false;
BEGIN
  IF OLD.role IS NOT DISTINCT FROM NEW.role THEN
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
    RAISE EXCEPTION 'Only administrators can modify user roles.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
