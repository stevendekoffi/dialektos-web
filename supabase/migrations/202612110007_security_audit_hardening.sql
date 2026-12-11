-- Migration 007: Strict financial ledger RLS (subscriptions) + learner_schedules summary

-- 1. Non-financial schedule table for learners_overview (keeps learners_overview security_invoker = true
--    while isolating raw subscriptions ledger amounts strictly to finance:read + owning learner)
CREATE TABLE IF NOT EXISTS public.learner_schedules (
  learner_id uuid PRIMARY KEY REFERENCES public.learners(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  renewal_date date NOT NULL,
  pending_completion_fcfa bigint NOT NULL DEFAULT 0 CHECK (pending_completion_fcfa >= 0),
  pending_completion_due_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS learner_schedules_plan_id_idx ON public.learner_schedules (plan_id);

ALTER TABLE public.learner_schedules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learner_schedules FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_schedules TO authenticated, service_role;

DROP POLICY IF EXISTS learner_schedules_select_policy ON public.learner_schedules;
DROP POLICY IF EXISTS learner_schedules_insert_policy ON public.learner_schedules;
DROP POLICY IF EXISTS learner_schedules_update_policy ON public.learner_schedules;
DROP POLICY IF EXISTS learner_schedules_delete_policy ON public.learner_schedules;

CREATE POLICY learner_schedules_select_policy
  ON public.learner_schedules FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR learner_id = (SELECT private.current_learner_id())
  );

CREATE POLICY learner_schedules_insert_policy
  ON public.learner_schedules FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('learners:write')));

CREATE POLICY learner_schedules_update_policy
  ON public.learner_schedules FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('learners:write')))
  WITH CHECK ((SELECT private.has_permission('learners:write')));

CREATE POLICY learner_schedules_delete_policy
  ON public.learner_schedules FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('learners:write')));

-- 2. Trigger keeping learner_schedules synced whenever subscriptions changes
CREATE OR REPLACE FUNCTION private.sync_learner_schedule_for(p_learner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_curr record;
  v_pending record;
BEGIN
  SELECT plan_id, renewal_date
  INTO v_curr
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  LIMIT 1;

  IF NOT FOUND THEN
    DELETE FROM public.learner_schedules WHERE learner_id = p_learner_id;
    RETURN;
  END IF;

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
    updated_at
  )
  VALUES (
    p_learner_id,
    v_curr.plan_id,
    v_curr.renewal_date,
    COALESCE(v_pending.remaining_amount_fcfa, 0),
    v_pending.second_payment_due_date,
    now()
  )
  ON CONFLICT (learner_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    renewal_date = EXCLUDED.renewal_date,
    pending_completion_fcfa = EXCLUDED.pending_completion_fcfa,
    pending_completion_due_date = EXCLUDED.pending_completion_due_date,
    updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_learner_schedule_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM private.sync_learner_schedule_for(OLD.learner_id);
    RETURN OLD;
  END IF;

  PERFORM private.sync_learner_schedule_for(NEW.learner_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_learner_schedule_on_subscriptions ON public.subscriptions;
CREATE TRIGGER sync_learner_schedule_on_subscriptions
  AFTER INSERT OR UPDATE OR DELETE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.sync_learner_schedule_trigger();

-- Backfill existing rows
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT DISTINCT learner_id FROM public.subscriptions LOOP
    PERFORM private.sync_learner_schedule_for(r.learner_id);
  END LOOP;
END $$;

-- 3. Update learners_overview to read schedule from learner_schedules instead of subscriptions
CREATE OR REPLACE VIEW public.learners_overview
WITH (security_invoker = true)
AS
SELECT
  l.id,
  l.profile_id,
  l.full_name,
  l.email,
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
  (ls.renewal_date - (now() AT TIME ZONE 'Europe/Paris')::date)::integer AS days_left,
  ls.pending_completion_fcfa,
  ls.pending_completion_due_date,
  l.enrolled_at,
  l.notes,
  l.created_at,
  l.updated_at
FROM public.learners l
JOIN public.learner_schedules ls
  ON ls.learner_id = l.id
JOIN public.plans p
  ON p.id = ls.plan_id
LEFT JOIN public.teachers t
  ON t.id = l.teacher_id;

GRANT SELECT ON TABLE public.learners_overview TO authenticated, service_role;

-- 4. Lock raw subscriptions financial ledger strictly to finance:read OR owning learner
DROP POLICY IF EXISTS subscriptions_select_policy ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_insert_policy ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_update_policy ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_delete_policy ON public.subscriptions;

CREATE POLICY subscriptions_select_policy
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('finance:read'))
    OR learner_id = (SELECT private.current_learner_id())
  );

CREATE POLICY subscriptions_insert_policy
  ON public.subscriptions FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('finance:read')));

CREATE POLICY subscriptions_update_policy
  ON public.subscriptions FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('finance:read')))
  WITH CHECK ((SELECT private.has_permission('finance:read')));

CREATE POLICY subscriptions_delete_policy
  ON public.subscriptions FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('finance:read')));

-- 5. Make operational learner RPCs enforce learners:write directly (SECURITY DEFINER)
--    so Ops without finance:read can still enroll/update/renew/settle learners without direct SELECT on subscriptions
CREATE OR REPLACE FUNCTION private.assert_learners_write()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR (SELECT auth.role()) = 'service_role'
     OR (session_user IN ('postgres', 'supabase_admin') AND (SELECT auth.uid()) IS NULL) THEN
    RETURN;
  END IF;

  IF NOT (SELECT private.has_permission('learners:write')) THEN
    RAISE EXCEPTION 'Missing permission learners:write.' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.assert_learners_write() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.assert_learners_write() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enroll_learner(
  p_full_name text,
  p_email text,
  p_english_level public.cefr_level,
  p_plan_id uuid,
  p_country_code text,
  p_status public.learner_status DEFAULT 'active',
  p_company_name text DEFAULT NULL,
  p_teacher_id uuid DEFAULT NULL,
  p_enrolled_at date DEFAULT NULL,
  p_renewal_date date DEFAULT NULL,
  p_payment_mode public.payment_mode DEFAULT 'full',
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_notes text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_learner_id uuid;
  v_plan record;
  v_enrolled_at date;
  v_renewal_date date;
  v_billing_days integer;
  v_paid_fcfa bigint;
  v_remaining_fcfa bigint;
  v_is_settled boolean;
  v_due_date date;
  v_sub_status public.subscription_status;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT id, name, price_fcfa, billing_period_days
  INTO v_plan
  FROM public.plans
  WHERE id = p_plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription plan not found.' USING ERRCODE = 'P0002';
  END IF;

  v_enrolled_at := COALESCE(p_enrolled_at, (now() AT TIME ZONE 'Europe/Paris')::date);
  v_renewal_date := COALESCE(p_renewal_date, v_enrolled_at + v_plan.billing_period_days);
  v_billing_days := GREATEST(1, LEAST(730, COALESCE((v_renewal_date - v_enrolled_at), v_plan.billing_period_days)));

  IF p_payment_mode = 'installment'::public.payment_mode THEN
    IF p_paid_amount_fcfa IS NOT NULL AND p_paid_amount_fcfa > v_plan.price_fcfa THEN
      RAISE EXCEPTION 'Paid amount cannot exceed plan price.' USING ERRCODE = '22023';
    END IF;
    v_paid_fcfa := LEAST(v_plan.price_fcfa, GREATEST(0, COALESCE(p_paid_amount_fcfa, round(v_plan.price_fcfa / 2.0)::bigint)));
    v_remaining_fcfa := GREATEST(0, v_plan.price_fcfa - v_paid_fcfa);
  ELSE
    v_paid_fcfa := v_plan.price_fcfa;
    v_remaining_fcfa := 0;
  END IF;

  v_is_settled := (v_remaining_fcfa = 0);
  v_due_date := CASE
    WHEN NOT v_is_settled THEN COALESCE(p_second_payment_due_date, v_enrolled_at + 30)
    ELSE NULL
  END;

  v_sub_status := CASE p_status
    WHEN 'churn'::public.learner_status THEN 'cancelled'::public.subscription_status
    WHEN 'paused'::public.learner_status THEN 'paused'::public.subscription_status
    ELSE 'active'::public.subscription_status
  END;

  INSERT INTO public.learners (
    full_name, email, company_name, country_code, english_level,
    status, teacher_id, enrolled_at, notes, created_by
  )
  VALUES (
    trim(p_full_name),
    lower(trim(p_email)),
    NULLIF(trim(COALESCE(p_company_name, '')), ''),
    upper(trim(p_country_code))::char(2),
    p_english_level,
    p_status,
    p_teacher_id,
    v_enrolled_at,
    COALESCE(trim(p_notes), ''),
    (SELECT auth.uid())
  )
  RETURNING id INTO v_learner_id;

  INSERT INTO public.subscriptions (
    learner_id, plan_id, kind, payment_mode, amount_fcfa, paid_amount_fcfa,
    remaining_amount_fcfa, second_payment_due_date, is_settled,
    billing_days, start_date, renewal_date, status, is_current
  )
  VALUES (
    v_learner_id,
    v_plan.id,
    'enrollment'::public.subscription_kind,
    COALESCE(p_payment_mode, 'full'::public.payment_mode),
    v_paid_fcfa,
    v_paid_fcfa,
    v_remaining_fcfa,
    v_due_date,
    v_is_settled,
    v_billing_days,
    v_enrolled_at,
    v_renewal_date,
    v_sub_status,
    true
  );

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    v_learner_id,
    'note'::public.learner_event_type,
    NULL,
    'Enrolled in ' || v_plan.name,
    (SELECT auth.uid()),
    v_actor
  );

  RETURN v_learner_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.renew_learner_subscription(
  p_learner_id uuid,
  p_days integer,
  p_plan_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_payment_mode public.payment_mode DEFAULT 'full',
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
  v_payment_date date;
  v_base_date date;
  v_next_renewal date;
  v_current_sub record;
  v_next_plan record;
  v_prev_plan_name text;
  v_paid_fcfa bigint;
  v_remaining_fcfa bigint;
  v_is_settled boolean;
  v_due_date date;
  v_new_sub_id uuid;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  IF p_days IS NULL OR p_days < 1 OR p_days > 730 THEN
    RAISE EXCEPTION 'Duration must be between 1 and 730 days.' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.learners WHERE id = p_learner_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT s.*, p.name AS plan_name
  INTO v_current_sub
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.learner_id = p_learner_id AND s.is_current = true
  FOR UPDATE OF s;

  SELECT id, name, price_fcfa
  INTO v_next_plan
  FROM public.plans
  WHERE id = COALESCE(p_plan_id, v_current_sub.plan_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target subscription plan not found.' USING ERRCODE = 'P0002';
  END IF;

  v_payment_date := COALESCE(p_start_date, v_today);
  IF p_start_date IS NOT NULL AND p_start_date <> v_today THEN
    v_base_date := v_payment_date;
  ELSIF v_current_sub.renewal_date IS NOT NULL AND v_current_sub.renewal_date >= v_payment_date THEN
    v_base_date := v_current_sub.renewal_date;
  ELSE
    v_base_date := v_payment_date;
  END IF;

  v_next_renewal := v_base_date + p_days;

  IF p_payment_mode = 'installment'::public.payment_mode THEN
    IF p_paid_amount_fcfa IS NOT NULL AND p_paid_amount_fcfa > v_next_plan.price_fcfa THEN
      RAISE EXCEPTION 'Paid amount cannot exceed plan price.' USING ERRCODE = '22023';
    END IF;
    v_paid_fcfa := LEAST(v_next_plan.price_fcfa, GREATEST(0, COALESCE(p_paid_amount_fcfa, round(v_next_plan.price_fcfa / 2.0)::bigint)));
    v_remaining_fcfa := GREATEST(0, v_next_plan.price_fcfa - v_paid_fcfa);
  ELSE
    v_paid_fcfa := v_next_plan.price_fcfa;
    v_remaining_fcfa := 0;
  END IF;

  v_is_settled := (v_remaining_fcfa = 0);
  v_due_date := CASE
    WHEN NOT v_is_settled THEN COALESCE(p_second_payment_due_date, v_payment_date + 30)
    ELSE NULL
  END;

  PERFORM set_config('app.actor_name', v_actor, true);
  UPDATE public.learners
  SET status = 'active'::public.learner_status
  WHERE id = p_learner_id;

  IF v_current_sub.id IS NOT NULL THEN
    UPDATE public.subscriptions
    SET is_current = false
    WHERE learner_id = p_learner_id AND is_current = true;
    v_prev_plan_name := v_current_sub.plan_name;
  END IF;

  INSERT INTO public.subscriptions (
    learner_id, plan_id, kind, payment_mode, amount_fcfa, paid_amount_fcfa,
    remaining_amount_fcfa, second_payment_due_date, is_settled,
    billing_days, start_date, renewal_date, status, is_current, note
  )
  VALUES (
    p_learner_id,
    v_next_plan.id,
    'renewal'::public.subscription_kind,
    COALESCE(p_payment_mode, 'full'::public.payment_mode),
    v_paid_fcfa,
    v_paid_fcfa,
    v_remaining_fcfa,
    v_due_date,
    v_is_settled,
    p_days,
    v_payment_date,
    v_next_renewal,
    'active'::public.subscription_status,
    true,
    COALESCE(trim(p_note), '')
  )
  RETURNING id INTO v_new_sub_id;

  IF v_current_sub.plan_id IS DISTINCT FROM v_next_plan.id AND v_prev_plan_name IS NOT NULL THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'plan_change'::public.learner_event_type,
      v_prev_plan_name,
      v_next_plan.name,
      (SELECT auth.uid()),
      v_actor
    );
  END IF;

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    p_learner_id,
    'renewal'::public.learner_event_type,
    COALESCE(v_current_sub.renewal_date::text, v_payment_date::text),
    v_next_renewal::text || ' (+' || p_days || ' days' ||
      CASE WHEN NULLIF(trim(COALESCE(p_note, '')), '') IS NOT NULL
           THEN ' — ' || trim(p_note)
           ELSE ''
      END || ')',
    (SELECT auth.uid()),
    v_actor
  );

  RETURN v_new_sub_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_installment_completion(
  p_learner_id uuid,
  p_payment_date date DEFAULT NULL,
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pending record;
  v_paid_on date := COALESCE(p_payment_date, (now() AT TIME ZONE 'Europe/Paris')::date);
  v_settled_amount bigint;
  v_was_current boolean;
  v_new_sub_id uuid;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  PERFORM 1 FROM public.learners WHERE id = p_learner_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT *
  INTO v_pending
  FROM public.subscriptions
  WHERE learner_id = p_learner_id
    AND is_settled = false
    AND remaining_amount_fcfa > 0
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending installment completion found for this learner.' USING ERRCODE = 'P0002';
  END IF;

  v_settled_amount := v_pending.remaining_amount_fcfa;
  v_was_current := v_pending.is_current;

  UPDATE public.subscriptions
  SET remaining_amount_fcfa = 0,
      is_settled = true,
      is_current = CASE WHEN v_was_current THEN false ELSE is_current END
  WHERE id = v_pending.id;

  INSERT INTO public.subscriptions (
    learner_id, plan_id, kind, payment_mode, amount_fcfa, paid_amount_fcfa,
    remaining_amount_fcfa, second_payment_due_date, is_settled,
    billing_days, start_date, renewal_date, status, is_current
  )
  VALUES (
    p_learner_id,
    v_pending.plan_id,
    'completion'::public.subscription_kind,
    'installment'::public.payment_mode,
    v_settled_amount,
    v_settled_amount,
    0,
    NULL,
    true,
    v_pending.billing_days,
    v_paid_on,
    v_pending.renewal_date,
    'active'::public.subscription_status,
    v_was_current
  )
  RETURNING id INTO v_new_sub_id;

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    p_learner_id,
    'renewal'::public.learner_event_type,
    v_settled_amount::text || ' FCFA balance due',
    'Installment completed on ' || v_paid_on::text,
    (SELECT auth.uid()),
    v_actor
  );

  RETURN v_new_sub_id;
END;
$$;

-- 6. Atomic update_learner_record RPC (syncs learners + current subscription schedule without needing raw subscriptions SELECT)
CREATE OR REPLACE FUNCTION public.update_learner_record(
  p_learner_id uuid,
  p_full_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_english_level public.cefr_level DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_status public.learner_status DEFAULT NULL,
  p_company_name text DEFAULT NULL,
  p_set_company boolean DEFAULT false,
  p_teacher_id uuid DEFAULT NULL,
  p_set_teacher boolean DEFAULT false,
  p_enrolled_at date DEFAULT NULL,
  p_renewal_date date DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_plan_id uuid;
  v_existing_plan_name text;
  v_curr_sub record;
  v_new_plan record;
  v_next_status public.learner_status;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT l.status, ls.plan_id, p.name
  INTO v_next_status, v_existing_plan_id, v_existing_plan_name
  FROM public.learners l
  JOIN public.learner_schedules ls ON ls.learner_id = l.id
  JOIN public.plans p ON p.id = ls.plan_id
  WHERE l.id = p_learner_id
  FOR UPDATE OF l;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.actor_name', v_actor, true);

  UPDATE public.learners
  SET
    full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
    email = COALESCE(NULLIF(lower(trim(p_email)), ''), email),
    english_level = COALESCE(p_english_level, english_level),
    country_code = COALESCE(NULLIF(upper(trim(p_country_code)), ''), country_code::text)::char(2),
    status = COALESCE(p_status, status),
    company_name = CASE WHEN p_set_company THEN NULLIF(trim(COALESCE(p_company_name, '')), '') ELSE company_name END,
    teacher_id = CASE WHEN p_set_teacher THEN p_teacher_id ELSE teacher_id END,
    enrolled_at = COALESCE(p_enrolled_at, enrolled_at),
    notes = COALESCE(p_notes, notes)
  WHERE id = p_learner_id;

  v_next_status := COALESCE(p_status, v_next_status);

  SELECT *
  INTO v_curr_sub
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  FOR UPDATE;

  IF FOUND THEN
    IF p_plan_id IS NOT NULL AND p_plan_id IS DISTINCT FROM v_existing_plan_id THEN
      SELECT id, name, price_fcfa
      INTO v_new_plan
      FROM public.plans
      WHERE id = p_plan_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Subscription plan not found.' USING ERRCODE = 'P0002';
      END IF;
    END IF;

    UPDATE public.subscriptions
    SET
      plan_id = COALESCE(v_new_plan.id, plan_id),
      amount_fcfa = CASE WHEN v_new_plan.id IS NOT NULL THEN v_new_plan.price_fcfa ELSE amount_fcfa END,
      paid_amount_fcfa = CASE WHEN v_new_plan.id IS NOT NULL AND is_settled THEN v_new_plan.price_fcfa ELSE paid_amount_fcfa END,
      renewal_date = COALESCE(p_renewal_date, renewal_date),
      start_date = CASE WHEN p_enrolled_at IS NOT NULL AND kind = 'enrollment' THEN p_enrolled_at ELSE start_date END,
      status = CASE v_next_status
        WHEN 'churn'::public.learner_status THEN 'cancelled'::public.subscription_status
        WHEN 'paused'::public.learner_status THEN 'paused'::public.subscription_status
        ELSE 'active'::public.subscription_status
      END
    WHERE id = v_curr_sub.id;

    IF v_new_plan.id IS NOT NULL THEN
      INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
      VALUES (
        p_learner_id,
        'plan_change'::public.learner_event_type,
        v_existing_plan_name,
        v_new_plan.name,
        (SELECT auth.uid()),
        v_actor
      );
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text) TO authenticated, service_role;

-- Attempt to revoke execute on Supabase helper rls_auto_enable if permitted
DO $$
BEGIN
  EXECUTE 'REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END $$;
