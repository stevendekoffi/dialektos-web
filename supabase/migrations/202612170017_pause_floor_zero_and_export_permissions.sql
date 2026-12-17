-- Migration 017: Clamp frozen pause days to >= 0 (never negative) and lock down
-- default Ops export permissions in private.has_permission().

-- 1. Fix any existing paused learners with negative frozen days
UPDATE public.learners
SET
  frozen_days_left = CASE
    WHEN frozen_days_left < 0 THEN 0
    ELSE frozen_days_left
  END,
  frozen_second_payment_days_left = CASE
    WHEN frozen_second_payment_days_left < 0 THEN 0
    ELSE frozen_second_payment_days_left
  END
WHERE frozen_days_left < 0
   OR frozen_second_payment_days_left < 0;

-- 2. Update private.exec_enroll_learner to floor frozen days at 0
CREATE OR REPLACE FUNCTION private.exec_enroll_learner(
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
  p_actor_name text DEFAULT 'Dialektos Staff',
  p_discount_type text DEFAULT 'none',
  p_discount_value numeric DEFAULT 0,
  p_phone_country_code text DEFAULT '',
  p_phone_number text DEFAULT '',
  p_churned_at date DEFAULT NULL,
  p_paused_at date DEFAULT NULL,
  p_pause_days integer DEFAULT NULL,
  p_pause_until date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan record;
  v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
  v_enrolled_at date := COALESCE(p_enrolled_at, v_today);
  v_renewal_date date;
  v_billing_days integer;
  v_discount_type text;
  v_discount_value numeric(10, 2);
  v_discount_fcfa bigint;
  v_net_price_fcfa bigint;
  v_default_first bigint;
  v_paid_fcfa bigint;
  v_remaining_fcfa bigint;
  v_is_settled boolean;
  v_due_date date;
  v_sub_status public.subscription_status;
  v_learner_id uuid;
  v_churned_at date := NULL;
  v_paused_at date := NULL;
  v_pause_days integer := NULL;
  v_pause_until date := NULL;
  v_frozen_days integer := NULL;
  v_frozen_2nd_days integer := NULL;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT id, slug, name, price_fcfa, billing_period_days
  INTO v_plan
  FROM public.plans
  WHERE id = p_plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected subscription plan does not exist.' USING ERRCODE = 'P0002';
  END IF;

  v_discount_type := CASE
    WHEN COALESCE(lower(trim(p_discount_type)), 'none') IN ('fixed', 'percent')
      THEN lower(trim(p_discount_type))
    ELSE 'none'
  END;
  v_discount_value := CASE
    WHEN v_discount_type = 'percent' THEN LEAST(100, GREATEST(0, COALESCE(p_discount_value, 0)))
    WHEN v_discount_type = 'fixed' THEN GREATEST(0, COALESCE(p_discount_value, 0))
    ELSE 0
  END;
  v_discount_fcfa := private.compute_discount_fcfa(v_plan.price_fcfa, v_discount_type, v_discount_value);
  v_net_price_fcfa := GREATEST(0, v_plan.price_fcfa - v_discount_fcfa);

  v_renewal_date := COALESCE(p_renewal_date, v_enrolled_at + v_plan.billing_period_days);
  v_billing_days := GREATEST(1, LEAST(730, COALESCE((v_renewal_date - v_enrolled_at), v_plan.billing_period_days)));

  IF p_payment_mode = 'installment'::public.payment_mode AND v_net_price_fcfa > 0 THEN
    IF p_paid_amount_fcfa IS NOT NULL AND p_paid_amount_fcfa > v_net_price_fcfa THEN
      RAISE EXCEPTION 'Paid amount cannot exceed discounted plan price.' USING ERRCODE = '22023';
    END IF;
    v_default_first := private.default_first_installment_fcfa(v_plan.slug, v_plan.name, v_net_price_fcfa);
    v_paid_fcfa := LEAST(
      v_net_price_fcfa,
      GREATEST(0, COALESCE(p_paid_amount_fcfa, v_default_first))
    );
    v_remaining_fcfa := GREATEST(0, v_net_price_fcfa - v_paid_fcfa);
  ELSE
    v_paid_fcfa := v_net_price_fcfa;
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

  IF p_status = 'churn'::public.learner_status THEN
    v_churned_at := COALESCE(p_churned_at, v_today);
  ELSIF p_status = 'paused'::public.learner_status THEN
    v_paused_at := COALESCE(p_paused_at, v_today);
    IF p_pause_until IS NOT NULL THEN
      v_pause_until := p_pause_until;
      v_pause_days := GREATEST(1, LEAST(730, (v_pause_until - v_paused_at)::integer));
    ELSE
      v_pause_days := GREATEST(1, LEAST(730, COALESCE(p_pause_days, 14)));
      v_pause_until := v_paused_at + v_pause_days;
    END IF;
    v_frozen_days := GREATEST(0, (v_renewal_date - v_paused_at)::integer);
    IF NOT v_is_settled AND v_due_date IS NOT NULL THEN
      v_frozen_2nd_days := GREATEST(0, (v_due_date - v_paused_at)::integer);
    END IF;
  END IF;

  INSERT INTO public.learners (
    full_name, email, phone_country_code, phone_number, company_name, country_code, english_level,
    status, teacher_id, enrolled_at, churned_at, paused_at, pause_days, pause_until,
    frozen_days_left, frozen_second_payment_days_left, notes, created_by
  )
  VALUES (
    trim(p_full_name),
    lower(trim(p_email)),
    COALESCE(trim(p_phone_country_code), ''),
    COALESCE(trim(p_phone_number), ''),
    NULLIF(trim(COALESCE(p_company_name, '')), ''),
    upper(trim(p_country_code))::char(2),
    p_english_level,
    p_status,
    p_teacher_id,
    v_enrolled_at,
    v_churned_at,
    v_paused_at,
    v_pause_days,
    v_pause_until,
    v_frozen_days,
    v_frozen_2nd_days,
    COALESCE(trim(p_notes), ''),
    (SELECT auth.uid())
  )
  RETURNING id INTO v_learner_id;

  INSERT INTO public.subscriptions (
    learner_id, plan_id, kind, payment_mode, amount_fcfa, paid_amount_fcfa,
    remaining_amount_fcfa, second_payment_due_date, is_settled,
    billing_days, start_date, renewal_date, status, is_current,
    discount_type, discount_value, discount_fcfa, cefr_level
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
    true,
    v_discount_type,
    v_discount_value,
    v_discount_fcfa,
    p_english_level
  );

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    v_learner_id,
    'note'::public.learner_event_type,
    NULL,
    'Enrolled in ' || v_plan.name || CASE WHEN v_discount_fcfa > 0 THEN ' (-' || v_discount_fcfa::text || ' FCFA discount)' ELSE '' END,
    (SELECT auth.uid()),
    v_actor
  );

  RETURN v_learner_id;
END;
$$;

-- 3. Update private.exec_pause_learner to floor frozen days at 0
CREATE OR REPLACE FUNCTION private.exec_pause_learner(
  p_learner_id uuid,
  p_paused_at date DEFAULT NULL,
  p_pause_days integer DEFAULT NULL,
  p_pause_until date DEFAULT NULL,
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
  v_paused_at date;
  v_pause_days integer;
  v_pause_until date;
  v_frozen_days integer;
  v_frozen_2nd_days integer := NULL;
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

  v_paused_at := COALESCE(p_paused_at, v_today);
  IF p_pause_until IS NOT NULL THEN
    IF p_pause_until <= v_paused_at THEN
      RAISE EXCEPTION 'Return date must be after pause start date.' USING ERRCODE = '22023';
    END IF;
    v_pause_until := p_pause_until;
    v_pause_days := GREATEST(1, LEAST(730, (v_pause_until - v_paused_at)::integer));
  ELSE
    v_pause_days := GREATEST(1, LEAST(730, COALESCE(p_pause_days, 14)));
    v_pause_until := v_paused_at + v_pause_days;
  END IF;

  IF v_current_sub.id IS NOT NULL THEN
    IF v_learner.status = 'paused'::public.learner_status AND v_learner.frozen_days_left IS NOT NULL THEN
      v_frozen_days := GREATEST(0, v_learner.frozen_days_left);
      v_frozen_2nd_days := CASE
        WHEN v_learner.frozen_second_payment_days_left IS NOT NULL
        THEN GREATEST(0, v_learner.frozen_second_payment_days_left)
        ELSE NULL
      END;
    ELSE
      v_frozen_days := GREATEST(0, (v_current_sub.renewal_date - v_paused_at)::integer);
      IF NOT v_current_sub.is_settled AND v_current_sub.remaining_amount_fcfa > 0 AND v_current_sub.second_payment_due_date IS NOT NULL THEN
        v_frozen_2nd_days := GREATEST(0, (v_current_sub.second_payment_due_date - v_paused_at)::integer);
      END IF;
    END IF;
  ELSE
    v_frozen_days := 0;
  END IF;

  PERFORM set_config('app.actor_name', v_actor, true);

  IF v_learner.status = 'churn'::public.learner_status THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      COALESCE(v_learner.churned_at::text, v_today::text),
      'Returned from churn (was churned on ' || COALESCE(v_learner.churned_at::text, v_today::text) || ')',
      (SELECT auth.uid()),
      v_actor
    );
  END IF;

  UPDATE public.learners
  SET
    status = 'paused'::public.learner_status,
    churned_at = NULL,
    paused_at = v_paused_at,
    pause_days = v_pause_days,
    pause_until = v_pause_until,
    frozen_days_left = v_frozen_days,
    frozen_second_payment_days_left = v_frozen_2nd_days
  WHERE id = p_learner_id;

  IF v_current_sub.id IS NOT NULL THEN
    UPDATE public.subscriptions
    SET status = 'paused'::public.subscription_status
    WHERE id = v_current_sub.id;
  END IF;

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    p_learner_id,
    'note'::public.learner_event_type,
    NULL,
    'Paused for ' || v_pause_days::text || ' days (' || v_paused_at::text || ' to ' || v_pause_until::text || '); ' ||
      v_frozen_days::text || ' subscription days frozen' ||
      CASE WHEN v_frozen_2nd_days IS NOT NULL
           THEN ' & ' || v_frozen_2nd_days::text || ' days frozen for 2nd installment'
           ELSE ''
      END ||
      CASE WHEN v_note <> '' THEN ' — ' || v_note ELSE '' END,
    (SELECT auth.uid()),
    v_actor
  );
END;
$$;

-- 4. Update private.exec_update_learner_record to floor frozen days at 0
CREATE OR REPLACE FUNCTION private.exec_update_learner_record(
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
  p_actor_name text DEFAULT 'Dialektos Staff',
  p_phone_country_code text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_set_phone boolean DEFAULT false,
  p_churned_at date DEFAULT NULL,
  p_paused_at date DEFAULT NULL,
  p_pause_days integer DEFAULT NULL,
  p_pause_until date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
  v_existing record;
  v_existing_plan_id uuid;
  v_existing_plan_name text;
  v_curr_sub record;
  v_next_start_date date;
  v_next_renewal_date date;
  v_new_plan_id uuid := NULL;
  v_new_plan_name text := NULL;
  v_new_plan_price bigint := NULL;
  v_next_status public.learner_status;
  v_next_churned_at date;
  v_next_paused_at date;
  v_next_pause_days integer;
  v_next_pause_until date;
  v_next_frozen_days integer;
  v_next_frozen_2nd_days integer;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT l.*, ls.plan_id AS sched_plan_id, p.name AS sched_plan_name
  INTO v_existing
  FROM public.learners l
  JOIN public.learner_schedules ls ON ls.learner_id = l.id
  JOIN public.plans p ON p.id = ls.plan_id
  WHERE l.id = p_learner_id
  FOR UPDATE OF l;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  v_existing_plan_id := v_existing.sched_plan_id;
  v_existing_plan_name := v_existing.sched_plan_name;
  v_next_status := COALESCE(p_status, v_existing.status);

  SELECT *
  INTO v_curr_sub
  FROM public.subscriptions
  WHERE learner_id = p_learner_id AND is_current = true
  FOR UPDATE;

  v_next_churned_at := v_existing.churned_at;
  v_next_paused_at := v_existing.paused_at;
  v_next_pause_days := v_existing.pause_days;
  v_next_pause_until := v_existing.pause_until;
  v_next_frozen_days := v_existing.frozen_days_left;
  v_next_frozen_2nd_days := v_existing.frozen_second_payment_days_left;

  IF v_next_status = 'churn'::public.learner_status THEN
    v_next_churned_at := COALESCE(p_churned_at, v_existing.churned_at, v_today);
    v_next_paused_at := NULL;
    v_next_pause_days := NULL;
    v_next_pause_until := NULL;
    v_next_frozen_days := NULL;
    v_next_frozen_2nd_days := NULL;
  ELSIF v_next_status = 'paused'::public.learner_status THEN
    v_next_churned_at := NULL;
    IF v_existing.status <> 'paused'::public.learner_status OR p_paused_at IS NOT NULL OR p_pause_days IS NOT NULL OR p_pause_until IS NOT NULL THEN
      v_next_paused_at := COALESCE(p_paused_at, v_existing.paused_at, v_today);
      IF p_pause_until IS NOT NULL THEN
        v_next_pause_until := p_pause_until;
        v_next_pause_days := GREATEST(1, LEAST(730, (v_next_pause_until - v_next_paused_at)::integer));
      ELSE
        v_next_pause_days := GREATEST(1, LEAST(730, COALESCE(p_pause_days, v_existing.pause_days, 14)));
        v_next_pause_until := v_next_paused_at + v_next_pause_days;
      END IF;
      IF v_existing.status <> 'paused'::public.learner_status AND v_curr_sub.id IS NOT NULL THEN
        v_next_frozen_days := GREATEST(0, (COALESCE(p_renewal_date, v_curr_sub.renewal_date) - v_next_paused_at)::integer);
        IF NOT v_curr_sub.is_settled AND v_curr_sub.remaining_amount_fcfa > 0 AND v_curr_sub.second_payment_due_date IS NOT NULL THEN
          v_next_frozen_2nd_days := GREATEST(0, (v_curr_sub.second_payment_due_date - v_next_paused_at)::integer);
        ELSE
          v_next_frozen_2nd_days := NULL;
        END IF;
      END IF;
    END IF;
  ELSE
    v_next_churned_at := NULL;
    v_next_paused_at := NULL;
    v_next_pause_days := NULL;
    v_next_pause_until := NULL;
    v_next_frozen_days := NULL;
    v_next_frozen_2nd_days := NULL;
  END IF;

  PERFORM set_config('app.actor_name', v_actor, true);

  IF v_existing.status = 'churn'::public.learner_status AND v_next_status <> 'churn'::public.learner_status THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      COALESCE(v_existing.churned_at::text, v_today::text),
      'Returned from churn (was churned on ' || COALESCE(v_existing.churned_at::text, v_today::text) || ')',
      (SELECT auth.uid()),
      v_actor
    );
  END IF;

  UPDATE public.learners
  SET
    full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
    email = COALESCE(NULLIF(lower(trim(p_email)), ''), email),
    phone_country_code = CASE WHEN p_set_phone THEN COALESCE(trim(p_phone_country_code), '') ELSE phone_country_code END,
    phone_number = CASE WHEN p_set_phone THEN COALESCE(trim(p_phone_number), '') ELSE phone_number END,
    english_level = COALESCE(p_english_level, english_level),
    country_code = COALESCE(NULLIF(upper(trim(p_country_code)), ''), country_code::text)::char(2),
    status = v_next_status,
    company_name = CASE WHEN p_set_company THEN NULLIF(trim(COALESCE(p_company_name, '')), '') ELSE company_name END,
    teacher_id = CASE WHEN p_set_teacher THEN p_teacher_id ELSE teacher_id END,
    enrolled_at = COALESCE(p_enrolled_at, enrolled_at),
    churned_at = v_next_churned_at,
    paused_at = v_next_paused_at,
    pause_days = v_next_pause_days,
    pause_until = v_next_pause_until,
    frozen_days_left = v_next_frozen_days,
    frozen_second_payment_days_left = v_next_frozen_2nd_days,
    notes = COALESCE(p_notes, notes)
  WHERE id = p_learner_id;

  IF v_curr_sub.id IS NOT NULL THEN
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
      WHEN p_enrolled_at IS NOT NULL AND v_curr_sub.kind = 'enrollment' THEN p_enrolled_at
      ELSE v_curr_sub.start_date
    END;

    IF v_existing.status = 'paused'::public.learner_status
       AND v_next_status = 'active'::public.learner_status
       AND (p_renewal_date IS NULL OR p_renewal_date = v_curr_sub.renewal_date)
       AND v_existing.frozen_days_left IS NOT NULL THEN
      v_next_renewal_date := v_today + GREATEST(0, v_existing.frozen_days_left);
    ELSE
      v_next_renewal_date := COALESCE(p_renewal_date, v_curr_sub.renewal_date);
    END IF;

    UPDATE public.subscriptions
    SET
      plan_id = COALESCE(v_new_plan_id, plan_id),
      amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled AND v_curr_sub.kind <> 'completion' THEN GREATEST(0, v_new_plan_price - discount_fcfa)
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN LEAST(paid_amount_fcfa, GREATEST(0, v_new_plan_price - discount_fcfa))
        ELSE amount_fcfa
      END,
      paid_amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled AND v_curr_sub.kind <> 'completion' THEN GREATEST(0, v_new_plan_price - discount_fcfa)
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN LEAST(paid_amount_fcfa, GREATEST(0, v_new_plan_price - discount_fcfa))
        ELSE paid_amount_fcfa
      END,
      remaining_amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled THEN 0
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN GREATEST(0, GREATEST(0, v_new_plan_price - discount_fcfa) - LEAST(paid_amount_fcfa, GREATEST(0, v_new_plan_price - discount_fcfa)))
        ELSE remaining_amount_fcfa
      END,
      start_date = v_next_start_date,
      renewal_date = v_next_renewal_date,
      billing_days = GREATEST(1, LEAST(730, COALESCE((v_next_renewal_date - v_next_start_date)::integer, billing_days))),
      second_payment_due_date = CASE
        WHEN v_existing.status = 'paused'::public.learner_status
             AND v_next_status = 'active'::public.learner_status
             AND NOT is_settled AND remaining_amount_fcfa > 0
             AND v_existing.frozen_second_payment_days_left IS NOT NULL
        THEN v_today + GREATEST(0, v_existing.frozen_second_payment_days_left)
        ELSE second_payment_due_date
      END,
      status = CASE v_next_status
        WHEN 'churn'::public.learner_status THEN 'cancelled'::public.subscription_status
        WHEN 'paused'::public.learner_status THEN 'paused'::public.subscription_status
        ELSE 'active'::public.subscription_status
      END
    WHERE id = v_curr_sub.id;

    IF v_curr_sub.kind <> 'enrollment' AND (p_enrolled_at IS NOT NULL OR p_renewal_date IS NOT NULL) THEN
      UPDATE public.subscriptions
      SET
        start_date = COALESCE(p_enrolled_at, start_date),
        renewal_date = CASE
          WHEN v_curr_sub.kind = 'completion' THEN v_next_renewal_date
          ELSE renewal_date
        END,
        billing_days = GREATEST(
          1,
          LEAST(
            730,
            (
              (CASE WHEN v_curr_sub.kind = 'completion' THEN v_next_renewal_date ELSE renewal_date END)
              - COALESCE(p_enrolled_at, start_date)
            )
          )
        )
      WHERE id = (
        SELECT id
        FROM public.subscriptions
        WHERE learner_id = p_learner_id AND kind = 'enrollment'
        ORDER BY created_at DESC
        LIMIT 1
      );
    END IF;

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

-- 5. Align private.has_permission default Ops list (exclude learners:export and operations:export by default)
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
