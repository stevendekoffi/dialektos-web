-- Migration 014:
-- 1. Support discounts and optional CEFR level progression when renewing a subscription
-- 2. Add transactional update_subscription_transaction RPC to edit recorded enrollments, renewals, and completions

DROP FUNCTION IF EXISTS public.renew_learner_subscription(
  uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text
);
DROP FUNCTION IF EXISTS private.exec_renew_learner_subscription(
  uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text
);

CREATE OR REPLACE FUNCTION private.exec_renew_learner_subscription(
  p_learner_id uuid,
  p_days integer,
  p_plan_id uuid,
  p_start_date date,
  p_payment_mode public.payment_mode,
  p_paid_amount_fcfa bigint,
  p_second_payment_due_date date,
  p_note text,
  p_actor_name text,
  p_discount_type text DEFAULT 'none',
  p_discount_value numeric DEFAULT 0,
  p_english_level public.cefr_level DEFAULT NULL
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
  v_discount_type text;
  v_discount_value numeric(10, 2);
  v_discount_fcfa bigint;
  v_net_price_fcfa bigint;
  v_default_first bigint;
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
  v_discount_fcfa := private.compute_discount_fcfa(v_next_plan.price_fcfa, v_discount_type, v_discount_value);
  v_net_price_fcfa := GREATEST(0, v_next_plan.price_fcfa - v_discount_fcfa);

  v_payment_date := COALESCE(p_start_date, v_today);
  IF p_start_date IS NOT NULL AND p_start_date <> v_today THEN
    v_base_date := v_payment_date;
  ELSIF v_current_sub.renewal_date IS NOT NULL AND v_current_sub.renewal_date >= v_payment_date THEN
    v_base_date := v_current_sub.renewal_date;
  ELSE
    v_base_date := v_payment_date;
  END IF;

  v_next_renewal := v_base_date + p_days;

  IF p_payment_mode = 'installment'::public.payment_mode AND v_net_price_fcfa > 0 THEN
    IF p_paid_amount_fcfa IS NOT NULL AND p_paid_amount_fcfa > v_net_price_fcfa THEN
      RAISE EXCEPTION 'Paid amount cannot exceed discounted plan price.' USING ERRCODE = '22023';
    END IF;
    v_default_first := private.default_first_installment_fcfa(v_next_plan.slug, v_next_plan.name, v_net_price_fcfa);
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
    WHEN NOT v_is_settled THEN COALESCE(
      p_second_payment_due_date,
      v_payment_date + GREATEST(1, round(COALESCE(p_days, v_next_plan.billing_period_days) / 2.0)::integer)
    )
    ELSE NULL
  END;

  PERFORM set_config('app.actor_name', v_actor, true);
  UPDATE public.learners
  SET
    status = 'active'::public.learner_status,
    english_level = COALESCE(p_english_level, english_level)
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
    billing_days, start_date, renewal_date, status, is_current, note,
    discount_type, discount_value, discount_fcfa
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
    COALESCE(trim(p_note), ''),
    v_discount_type,
    v_discount_value,
    v_discount_fcfa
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
      CASE WHEN v_discount_fcfa > 0
           THEN ', discount -' || v_discount_fcfa::text || ' FCFA'
           ELSE ''
      END ||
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

CREATE OR REPLACE FUNCTION public.renew_learner_subscription(
  p_learner_id uuid,
  p_days integer,
  p_plan_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_payment_mode public.payment_mode DEFAULT 'full',
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff',
  p_discount_type text DEFAULT 'none',
  p_discount_value numeric DEFAULT 0,
  p_english_level public.cefr_level DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_renew_learner_subscription(
    p_learner_id, p_days, p_plan_id, p_start_date,
    p_payment_mode, p_paid_amount_fcfa, p_second_payment_due_date,
    p_note, p_actor_name, p_discount_type, p_discount_value, p_english_level
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.exec_update_subscription_transaction(
  p_subscription_id uuid,
  p_plan_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_renewal_date date DEFAULT NULL,
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_remaining_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_set_second_due boolean DEFAULT false,
  p_discount_type text DEFAULT NULL,
  p_discount_value numeric DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub record;
  v_plan record;
  v_start_date date;
  v_renewal_date date;
  v_billing_days integer;
  v_discount_type text;
  v_discount_value numeric(10, 2);
  v_discount_fcfa bigint;
  v_paid_fcfa bigint;
  v_remaining_fcfa bigint;
  v_is_settled boolean;
  v_payment_mode public.payment_mode;
  v_due_date date;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  SELECT *
  INTO v_sub
  FROM public.subscriptions
  WHERE id = p_subscription_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction record not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT id, price_fcfa
  INTO v_plan
  FROM public.plans
  WHERE id = COALESCE(p_plan_id, v_sub.plan_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target plan not found.' USING ERRCODE = 'P0002';
  END IF;

  v_start_date := COALESCE(p_start_date, v_sub.start_date);
  v_renewal_date := COALESCE(p_renewal_date, v_sub.renewal_date);
  v_billing_days := GREATEST(
    1,
    LEAST(730, COALESCE((v_renewal_date - v_start_date), v_sub.billing_days))
  );
  IF (v_renewal_date - v_start_date) <= 0 THEN
    v_billing_days := v_sub.billing_days;
  END IF;

  v_paid_fcfa := GREATEST(0, COALESCE(p_paid_amount_fcfa, v_sub.paid_amount_fcfa));

  IF v_sub.kind = 'completion'::public.subscription_kind THEN
    UPDATE public.subscriptions
    SET
      plan_id = v_plan.id,
      start_date = v_start_date,
      renewal_date = v_renewal_date,
      billing_days = v_billing_days,
      amount_fcfa = v_paid_fcfa,
      paid_amount_fcfa = v_paid_fcfa,
      remaining_amount_fcfa = 0,
      second_payment_due_date = NULL,
      is_settled = true,
      note = COALESCE(trim(p_note), note)
    WHERE id = p_subscription_id;
  ELSE
    v_discount_type := CASE
      WHEN COALESCE(lower(trim(COALESCE(p_discount_type, v_sub.discount_type))), 'none') IN ('fixed', 'percent')
        THEN lower(trim(COALESCE(p_discount_type, v_sub.discount_type)))
      ELSE 'none'
    END;
    v_discount_value := CASE
      WHEN v_discount_type = 'percent'
        THEN LEAST(100, GREATEST(0, COALESCE(p_discount_value, v_sub.discount_value, 0)))
      WHEN v_discount_type = 'fixed'
        THEN GREATEST(0, COALESCE(p_discount_value, v_sub.discount_value, 0))
      ELSE 0
    END;
    v_discount_fcfa := private.compute_discount_fcfa(
      v_plan.price_fcfa, v_discount_type, v_discount_value
    );
    v_remaining_fcfa := GREATEST(
      0, COALESCE(p_remaining_amount_fcfa, v_sub.remaining_amount_fcfa)
    );
    v_is_settled := (v_remaining_fcfa = 0);
    v_payment_mode := CASE
      WHEN v_remaining_fcfa > 0 OR v_sub.payment_mode = 'installment'::public.payment_mode
        THEN 'installment'::public.payment_mode
      ELSE 'full'::public.payment_mode
    END;
    v_due_date := CASE
      WHEN v_is_settled THEN NULL
      WHEN p_set_second_due THEN p_second_payment_due_date
      ELSE v_sub.second_payment_due_date
    END;

    UPDATE public.subscriptions
    SET
      plan_id = v_plan.id,
      start_date = v_start_date,
      renewal_date = v_renewal_date,
      billing_days = v_billing_days,
      amount_fcfa = v_paid_fcfa,
      paid_amount_fcfa = v_paid_fcfa,
      remaining_amount_fcfa = v_remaining_fcfa,
      payment_mode = v_payment_mode,
      second_payment_due_date = v_due_date,
      is_settled = v_is_settled,
      discount_type = v_discount_type,
      discount_value = v_discount_value,
      discount_fcfa = v_discount_fcfa,
      note = COALESCE(trim(p_note), note)
    WHERE id = p_subscription_id;
  END IF;

  IF v_sub.kind = 'enrollment'::public.subscription_kind AND p_start_date IS NOT NULL THEN
    PERFORM set_config('app.actor_name', v_actor, true);
    UPDATE public.learners
    SET enrolled_at = v_start_date
    WHERE id = v_sub.learner_id;
  END IF;

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    v_sub.learner_id,
    'note'::public.learner_event_type,
    v_sub.paid_amount_fcfa::text || ' FCFA (' || v_sub.start_date::text || ')',
    'Edited ' || v_sub.kind::text || ' transaction: ' || v_paid_fcfa::text || ' FCFA (' || v_start_date::text || ')',
    (SELECT auth.uid()),
    v_actor
  );

  RETURN v_sub.learner_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_subscription_transaction(
  p_subscription_id uuid,
  p_plan_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_renewal_date date DEFAULT NULL,
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_remaining_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_set_second_due boolean DEFAULT false,
  p_discount_type text DEFAULT NULL,
  p_discount_value numeric DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_update_subscription_transaction(
    p_subscription_id, p_plan_id, p_start_date, p_renewal_date,
    p_paid_amount_fcfa, p_remaining_amount_fcfa, p_second_payment_due_date,
    p_set_second_due, p_discount_type, p_discount_value, p_note, p_actor_name
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION
  private.exec_renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text, text, numeric, public.cefr_level),
  private.exec_update_subscription_transaction(uuid, uuid, date, date, bigint, bigint, date, boolean, text, numeric, text, text),
  public.renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text, text, numeric, public.cefr_level),
  public.update_subscription_transaction(uuid, uuid, date, date, bigint, bigint, date, boolean, text, numeric, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  private.exec_renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text, text, numeric, public.cefr_level),
  private.exec_update_subscription_transaction(uuid, uuid, date, date, bigint, bigint, date, boolean, text, numeric, text, text),
  public.renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text, text, numeric, public.cefr_level),
  public.update_subscription_transaction(uuid, uuid, date, date, bigint, bigint, date, boolean, text, numeric, text, text)
TO authenticated, service_role;
