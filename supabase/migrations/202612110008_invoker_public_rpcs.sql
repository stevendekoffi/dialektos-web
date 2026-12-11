-- Migration 008: Keep public RPCs SECURITY INVOKER and isolate SECURITY DEFINER
-- subscription writes inside the non-exposed private schema (0 Security Advisor lints on public schema)

CREATE OR REPLACE FUNCTION private.exec_enroll_learner(
  p_full_name text,
  p_email text,
  p_english_level public.cefr_level,
  p_plan_id uuid,
  p_country_code text,
  p_status public.learner_status,
  p_company_name text,
  p_teacher_id uuid,
  p_enrolled_at date,
  p_renewal_date date,
  p_payment_mode public.payment_mode,
  p_paid_amount_fcfa bigint,
  p_second_payment_due_date date,
  p_notes text,
  p_actor_name text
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

CREATE OR REPLACE FUNCTION private.exec_renew_learner_subscription(
  p_learner_id uuid,
  p_days integer,
  p_plan_id uuid,
  p_start_date date,
  p_payment_mode public.payment_mode,
  p_paid_amount_fcfa bigint,
  p_second_payment_due_date date,
  p_note text,
  p_actor_name text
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

CREATE OR REPLACE FUNCTION private.exec_record_installment_completion(
  p_learner_id uuid,
  p_payment_date date,
  p_actor_name text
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

CREATE OR REPLACE FUNCTION private.exec_update_learner_record(
  p_learner_id uuid,
  p_full_name text,
  p_email text,
  p_english_level public.cefr_level,
  p_country_code text,
  p_status public.learner_status,
  p_company_name text,
  p_set_company boolean,
  p_teacher_id uuid,
  p_set_teacher boolean,
  p_enrolled_at date,
  p_renewal_date date,
  p_plan_id uuid,
  p_notes text,
  p_actor_name text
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

REVOKE EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text),
  private.exec_renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text),
  private.exec_record_installment_completion(uuid, date, text),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text),
  private.exec_renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text),
  private.exec_record_installment_completion(uuid, date, text),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
TO authenticated, service_role;

-- Switch public wrappers back to SECURITY INVOKER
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
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_enroll_learner(
    p_full_name, p_email, p_english_level, p_plan_id, p_country_code,
    p_status, p_company_name, p_teacher_id, p_enrolled_at, p_renewal_date,
    p_payment_mode, p_paid_amount_fcfa, p_second_payment_due_date, p_notes, p_actor_name
  );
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
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_renew_learner_subscription(
    p_learner_id, p_days, p_plan_id, p_start_date,
    p_payment_mode, p_paid_amount_fcfa, p_second_payment_due_date, p_note, p_actor_name
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_installment_completion(
  p_learner_id uuid,
  p_payment_date date DEFAULT NULL,
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_record_installment_completion(
    p_learner_id, p_payment_date, p_actor_name
  );
END;
$$;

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
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.exec_update_learner_record(
    p_learner_id, p_full_name, p_email, p_english_level, p_country_code,
    p_status, p_company_name, p_set_company, p_teacher_id, p_set_teacher,
    p_enrolled_at, p_renewal_date, p_plan_id, p_notes, p_actor_name
  );
END;
$$;
