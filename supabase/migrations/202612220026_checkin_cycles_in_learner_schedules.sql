-- Migration 026: Expose non-financial subscription cycle dates on public.learner_schedules
-- so Operations staff without finance:read can still compute 30/60/90-day check-ins accurately.

ALTER TABLE public.learner_schedules
  ADD COLUMN IF NOT EXISTS cycle_subscription_id uuid NULL,
  ADD COLUMN IF NOT EXISTS cycle_start_date date NULL,
  ADD COLUMN IF NOT EXISTS cycle_billing_days integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS cycle_pause_days integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION private.sync_learner_schedule_for(p_learner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_curr record;
  v_cycle record;
  v_pending record;
BEGIN
  SELECT id, plan_id, renewal_date, start_date, billing_days, cycle_pause_days
  INTO v_curr
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  LIMIT 1;

  IF NOT FOUND THEN
    DELETE FROM public.learner_schedules WHERE learner_id = p_learner_id;
    RETURN;
  END IF;

  SELECT id, start_date, billing_days, cycle_pause_days
  INTO v_cycle
  FROM public.subscriptions
  WHERE learner_id = p_learner_id
    AND kind IN ('enrollment'::public.subscription_kind, 'renewal'::public.subscription_kind)
  ORDER BY start_date DESC, created_at DESC
  LIMIT 1;

  SELECT remaining_amount_fcfa, second_payment_due_date
  INTO v_pending
  FROM public.subscriptions
  WHERE learner_id = p_learner_id
    AND is_settled = false
    AND remaining_amount_fcfa > 0
  ORDER BY created_at DESC
  LIMIT 1;

  INSERT INTO public.learner_schedules (
    learner_id,
    plan_id,
    renewal_date,
    pending_completion_fcfa,
    pending_completion_due_date,
    cycle_subscription_id,
    cycle_start_date,
    cycle_billing_days,
    cycle_pause_days,
    updated_at
  )
  VALUES (
    p_learner_id,
    v_curr.plan_id,
    v_curr.renewal_date,
    COALESCE(v_pending.remaining_amount_fcfa, 0),
    v_pending.second_payment_due_date,
    COALESCE(v_cycle.id, v_curr.id),
    COALESCE(v_cycle.start_date, v_curr.start_date),
    GREATEST(COALESCE(v_cycle.billing_days, v_curr.billing_days), v_curr.billing_days),
    GREATEST(COALESCE(v_cycle.cycle_pause_days, 0), COALESCE(v_curr.cycle_pause_days, 0)),
    now()
  )
  ON CONFLICT (learner_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    renewal_date = EXCLUDED.renewal_date,
    pending_completion_fcfa = EXCLUDED.pending_completion_fcfa,
    pending_completion_due_date = EXCLUDED.pending_completion_due_date,
    cycle_subscription_id = EXCLUDED.cycle_subscription_id,
    cycle_start_date = EXCLUDED.cycle_start_date,
    cycle_billing_days = EXCLUDED.cycle_billing_days,
    cycle_pause_days = EXCLUDED.cycle_pause_days,
    updated_at = now();
END;
$$;

-- Backfill existing learner_schedules rows
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT DISTINCT learner_id FROM public.subscriptions LOOP
    PERFORM private.sync_learner_schedule_for(r.learner_id);
  END LOOP;
END $$;
