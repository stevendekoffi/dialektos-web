-- Migration 023: 30/60/90-day learner check-ins tracker, accumulated pause days per subscription cycle,
-- and learners:profile granular permission support.

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS cycle_pause_days integer NOT NULL DEFAULT 0;

-- Track completed 30/60/90-day check-ins per subscription cycle
CREATE TABLE IF NOT EXISTS public.learner_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  milestone_day integer NOT NULL CHECK (milestone_day IN (30, 60, 90, 120, 150, 180)),
  due_date date NOT NULL,
  checked_in_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Paris')::date,
  note text NOT NULL DEFAULT '',
  actor_name text NOT NULL DEFAULT 'Dialektos Staff',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, milestone_day)
);

CREATE INDEX IF NOT EXISTS learner_checkins_learner_idx
  ON public.learner_checkins (learner_id, checked_in_date DESC);

CREATE INDEX IF NOT EXISTS learner_checkins_sub_milestone_idx
  ON public.learner_checkins (subscription_id, milestone_day);

ALTER TABLE public.learner_checkins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS learner_checkins_select_policy ON public.learner_checkins;
DROP POLICY IF EXISTS learner_checkins_insert_policy ON public.learner_checkins;
DROP POLICY IF EXISTS learner_checkins_update_policy ON public.learner_checkins;
DROP POLICY IF EXISTS learner_checkins_delete_policy ON public.learner_checkins;

CREATE POLICY learner_checkins_select_policy
  ON public.learner_checkins FOR SELECT
  TO authenticated
  USING ((SELECT private.is_staff()));

CREATE POLICY learner_checkins_insert_policy
  ON public.learner_checkins FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.has_permission('operations:write'))
    OR (SELECT private.has_permission('learners:write'))
  );

CREATE POLICY learner_checkins_update_policy
  ON public.learner_checkins FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:write'))
    OR (SELECT private.has_permission('learners:write'))
  )
  WITH CHECK (
    (SELECT private.has_permission('operations:write'))
    OR (SELECT private.has_permission('learners:write'))
  );

CREATE POLICY learner_checkins_delete_policy
  ON public.learner_checkins FOR DELETE
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:write'))
    OR (SELECT private.has_permission('learners:write'))
  );

-- Update private.has_permission default ops set to include learners:profile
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
              'learners:profile',
              'learners:write',
              'learners:progress_report',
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

-- Update exec_resume_learner to accumulate shifted pause days on the current cycle subscription
CREATE OR REPLACE FUNCTION private.exec_resume_learner(
  p_learner_id uuid,
  p_resume_date date DEFAULT NULL,
  p_frozen_days_override integer DEFAULT NULL,
  p_frozen_second_payment_days_override integer DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
  v_learner record;
  v_current_sub record;
  v_resume_date date;
  v_frozen_days integer;
  v_frozen_2nd_days integer;
  v_next_renewal date;
  v_next_2nd_due date := NULL;
  v_added_pause_days integer := 0;
  v_note text := COALESCE(trim(p_note), '');
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT * INTO v_learner
  FROM public.learners
  WHERE id = p_learner_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_current_sub
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  FOR UPDATE;

  v_resume_date := COALESCE(p_resume_date, v_today);

  IF v_learner.status = 'churn'::public.learner_status THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      COALESCE(v_learner.churned_at::text, v_resume_date::text),
      'Returned from churn (was churned on ' || COALESCE(v_learner.churned_at::text, v_resume_date::text) || ')' ||
        CASE WHEN v_note <> '' THEN ' — ' || v_note ELSE '' END,
      (SELECT auth.uid()),
      v_actor
    );
  END IF;

  PERFORM set_config('app.actor_name', v_actor, true);

  IF v_current_sub.id IS NOT NULL AND v_learner.status = 'paused'::public.learner_status THEN
    v_frozen_days := COALESCE(
      p_frozen_days_override,
      v_learner.frozen_days_left,
      GREATEST(0, (v_current_sub.renewal_date - v_resume_date)::integer)
    );
    v_next_renewal := v_resume_date + v_frozen_days;
    v_added_pause_days := GREATEST(0, (v_next_renewal - v_current_sub.renewal_date)::integer);

    IF NOT v_current_sub.is_settled AND v_current_sub.remaining_amount_fcfa > 0 THEN
      v_frozen_2nd_days := COALESCE(
        p_frozen_second_payment_days_override,
        v_learner.frozen_second_payment_days_left
      );
      IF v_frozen_2nd_days IS NOT NULL THEN
        v_next_2nd_due := v_resume_date + v_frozen_2nd_days;
      ELSE
        v_next_2nd_due := v_current_sub.second_payment_due_date;
      END IF;
    END IF;

    UPDATE public.subscriptions
    SET
      status = 'active'::public.subscription_status,
      renewal_date = v_next_renewal,
      cycle_pause_days = cycle_pause_days + v_added_pause_days,
      billing_days = GREATEST(1, LEAST(730, COALESCE((v_next_renewal - start_date)::integer, billing_days))),
      second_payment_due_date = CASE
        WHEN NOT is_settled AND remaining_amount_fcfa > 0 THEN v_next_2nd_due
        ELSE second_payment_due_date
      END
    WHERE id = v_current_sub.id;

    -- Keep original enrollment/renewal cycle row aligned if current row is a completion
    IF v_current_sub.kind = 'completion'::public.subscription_kind THEN
      UPDATE public.subscriptions
      SET
        renewal_date = v_next_renewal,
        cycle_pause_days = cycle_pause_days + v_added_pause_days,
        billing_days = GREATEST(1, LEAST(730, COALESCE((v_next_renewal - start_date)::integer, billing_days)))
      WHERE id = (
        SELECT id
        FROM public.subscriptions
        WHERE learner_id = p_learner_id
          AND kind IN ('enrollment'::public.subscription_kind, 'renewal'::public.subscription_kind)
        ORDER BY created_at DESC
        LIMIT 1
      );
    END IF;

    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      v_current_sub.renewal_date::text,
      'Resumed from pause on ' || v_resume_date::text || ' — renewal shifted to ' || v_next_renewal::text ||
        CASE WHEN v_note <> '' THEN ' (' || v_note || ')' ELSE '' END,
      (SELECT auth.uid()),
      v_actor
    );
  ELSIF v_current_sub.id IS NOT NULL THEN
    UPDATE public.subscriptions
    SET status = 'active'::public.subscription_status
    WHERE id = v_current_sub.id;
  END IF;

  UPDATE public.learners
  SET
    status = 'active'::public.learner_status,
    paused_at = NULL,
    pause_days = NULL,
    pause_until = NULL,
    frozen_days_left = NULL,
    frozen_second_payment_days_left = NULL,
    churned_at = NULL
  WHERE id = p_learner_id;
END;
$$;
