-- Migration 010: Align Next Payment (completion or renewal) dates across views & RPCs,
-- enforce plan-based installment defaults, and keep billing_days/amounts consistent on edits.

-- 1. Update learners_overview so days_left and next_payment_date reflect the next payment due
-- (2nd installment completion due date when unsettled, otherwise cycle renewal_date)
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
  (
    COALESCE(
      CASE
        WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
        THEN ls.pending_completion_due_date
        ELSE NULL
      END,
      ls.renewal_date
    ) - (now() AT TIME ZONE 'Europe/Paris')::date
  )::integer AS days_left,
  ls.pending_completion_fcfa,
  ls.pending_completion_due_date,
  l.enrolled_at,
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
  END AS next_payment_type
FROM public.learners l
JOIN public.learner_schedules ls
  ON ls.learner_id = l.id
JOIN public.plans p
  ON p.id = ls.plan_id
LEFT JOIN public.teachers t
  ON t.id = l.teacher_id;

GRANT SELECT ON TABLE public.learners_overview TO authenticated, service_role;

-- 2. Default first installment helper aligned with Booster (100k) and Booster+ (110k)
CREATE OR REPLACE FUNCTION private.default_first_installment_fcfa(
  p_plan_slug text,
  p_plan_name text,
  p_price_fcfa bigint
)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN (lower(trim(COALESCE(p_plan_slug, ''))) = 'booster-plus' OR lower(trim(COALESCE(p_plan_name, ''))) = 'booster+')
         AND p_price_fcfa > 110000
      THEN 110000::bigint
    WHEN (lower(trim(COALESCE(p_plan_slug, ''))) = 'booster' OR lower(trim(COALESCE(p_plan_name, ''))) = 'booster')
         AND p_price_fcfa > 100000
      THEN 100000::bigint
    ELSE round(p_price_fcfa / 2.0)::bigint
  END;
$$;

-- 3. Update private.exec_enroll_learner to use intrinsic plan duration & installment defaults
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

  SELECT id, slug, name, price_fcfa, billing_period_days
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
    v_paid_fcfa := LEAST(
      v_plan.price_fcfa,
      GREATEST(0, COALESCE(p_paid_amount_fcfa, private.default_first_installment_fcfa(v_plan.slug, v_plan.name, v_plan.price_fcfa)))
    );
    v_remaining_fcfa := GREATEST(0, v_plan.price_fcfa - v_paid_fcfa);
  ELSE
    v_paid_fcfa := v_plan.price_fcfa;
    v_remaining_fcfa := 0;
  END IF;

  v_is_settled := (v_remaining_fcfa = 0);
  v_due_date := CASE
    WHEN NOT v_is_settled THEN COALESCE(
      p_second_payment_due_date,
      v_enrolled_at + GREATEST(1, round(v_plan.billing_period_days / 2.0)::integer)
    )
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

-- 4. Update private.exec_renew_learner_subscription installment defaults & due date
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

  SELECT id, slug, name, price_fcfa, billing_period_days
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
    v_paid_fcfa := LEAST(
      v_next_plan.price_fcfa,
      GREATEST(0, COALESCE(p_paid_amount_fcfa, private.default_first_installment_fcfa(v_next_plan.slug, v_next_plan.name, v_next_plan.price_fcfa)))
    );
    v_remaining_fcfa := GREATEST(0, v_next_plan.price_fcfa - v_paid_fcfa);
  ELSE
    v_paid_fcfa := v_next_plan.price_fcfa;
    v_remaining_fcfa := 0;
  END IF;

  v_is_settled := (v_remaining_fcfa = 0);
  v_due_date := CASE
    WHEN NOT v_is_settled THEN COALESCE(
      p_second_payment_due_date,
      v_payment_date + GREATEST(1, round(COALESCE(p_days, v_next_plan.billing_period_days) / 2.0)::integer)
    )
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

-- 5. Keep billing_days and unsettled installment amounts accurate when updating learner records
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
  v_curr_sub_id uuid;
  v_curr_start_date date;
  v_curr_renewal_date date;
  v_curr_kind public.subscription_kind;
  v_next_start_date date;
  v_next_renewal_date date;
  v_new_plan_id uuid := NULL;
  v_new_plan_name text := NULL;
  v_new_plan_price bigint := NULL;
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

  SELECT id, start_date, renewal_date, kind
  INTO v_curr_sub_id, v_curr_start_date, v_curr_renewal_date, v_curr_kind
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  FOR UPDATE;

  IF FOUND THEN
    IF p_plan_id IS NOT NULL AND p_plan_id IS DISTINCT FROM v_existing_plan_id THEN
      SELECT id, name, price_fcfa
      INTO v_new_plan_id, v_new_plan_name, v_new_plan_price
      FROM public.plans
      WHERE id = p_plan_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Subscription plan not found.' USING ERRCODE = 'P0002';
      END IF;
    END IF;

    v_next_start_date := CASE
      WHEN p_enrolled_at IS NOT NULL AND v_curr_kind = 'enrollment' THEN p_enrolled_at
      ELSE v_curr_start_date
    END;
    v_next_renewal_date := COALESCE(p_renewal_date, v_curr_renewal_date);

    UPDATE public.subscriptions
    SET
      plan_id = COALESCE(v_new_plan_id, plan_id),
      amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled THEN v_new_plan_price
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN LEAST(paid_amount_fcfa, v_new_plan_price)
        ELSE amount_fcfa
      END,
      paid_amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled THEN v_new_plan_price
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN LEAST(paid_amount_fcfa, v_new_plan_price)
        ELSE paid_amount_fcfa
      END,
      remaining_amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled THEN 0
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN GREATEST(0, v_new_plan_price - LEAST(paid_amount_fcfa, v_new_plan_price))
        ELSE remaining_amount_fcfa
      END,
      start_date = v_next_start_date,
      renewal_date = v_next_renewal_date,
      billing_days = GREATEST(1, LEAST(730, (v_next_renewal_date - v_next_start_date))),
      status = CASE v_next_status
        WHEN 'churn'::public.learner_status THEN 'cancelled'::public.subscription_status
        WHEN 'paused'::public.learner_status THEN 'paused'::public.subscription_status
        ELSE 'active'::public.subscription_status
      END
    WHERE id = v_curr_sub_id;

    IF v_new_plan_id IS NOT NULL THEN
      INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
      VALUES (
        p_learner_id,
        'plan_change'::public.learner_event_type,
        v_existing_plan_name,
        v_new_plan_name,
        (SELECT auth.uid()),
        v_actor
      );
    END IF;
  END IF;
END;
$$;
