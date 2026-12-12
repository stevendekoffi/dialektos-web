-- Migration 011:
-- 1. Add discount tracking columns on public.subscriptions
-- 2. Harmonize public.cefr_level enum to ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1') (no C2)
-- 3. Fix exec_update_learner_record so Enrolled / Period start / Renewal date stay synchronized across enrollment + completion rows
-- 4. Reconcile Kabran-Blé Max-Elie's existing enrollment dates

-- 1. Discount columns on subscriptions
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none', 'fixed', 'percent')),
  ADD COLUMN IF NOT EXISTS discount_value numeric(10, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  ADD COLUMN IF NOT EXISTS discount_fcfa bigint NOT NULL DEFAULT 0 CHECK (discount_fcfa >= 0);

-- 2. Drop dependent view & RPCs before swapping cefr_level enum
DROP VIEW IF EXISTS public.learners_overview;
DROP FUNCTION IF EXISTS public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text);
DROP FUNCTION IF EXISTS public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text);
DROP FUNCTION IF EXISTS private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text);
DROP FUNCTION IF EXISTS private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text);

-- 3. Recreate public.cefr_level as ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1')
CREATE TYPE public.cefr_level_v2 AS ENUM ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1');

ALTER TABLE public.learners
  ALTER COLUMN english_level TYPE public.cefr_level_v2
  USING (
    CASE
      WHEN english_level::text = 'C2' THEN 'C1'::public.cefr_level_v2
      ELSE english_level::text::public.cefr_level_v2
    END
  );

ALTER TABLE public.teachers
  ALTER COLUMN classes_taught DROP DEFAULT,
  ALTER COLUMN classes_taught TYPE public.cefr_level_v2[]
  USING array_replace(classes_taught::text[], 'C2', 'C1')::public.cefr_level_v2[],
  ALTER COLUMN classes_taught SET DEFAULT '{}'::public.cefr_level_v2[];

DROP TYPE public.cefr_level;
ALTER TYPE public.cefr_level_v2 RENAME TO cefr_level;

-- 4. Recreate learners_overview view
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

-- 5. Helper to compute discount amount in FCFA
CREATE OR REPLACE FUNCTION private.compute_discount_fcfa(
  p_list_price bigint,
  p_discount_type text,
  p_discount_value numeric
)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN COALESCE(p_discount_type, 'none') = 'fixed' THEN
      LEAST(p_list_price, GREATEST(0, round(COALESCE(p_discount_value, 0))::bigint))
    WHEN COALESCE(p_discount_type, 'none') = 'percent' THEN
      LEAST(
        p_list_price,
        GREATEST(0, round(p_list_price * (LEAST(100, GREATEST(0, COALESCE(p_discount_value, 0))) / 100.0))::bigint)
      )
    ELSE 0::bigint
  END;
$$;

-- 6. Recreate private.exec_enroll_learner with discount support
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
  p_actor_name text,
  p_discount_type text DEFAULT 'none',
  p_discount_value numeric DEFAULT 0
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

  v_enrolled_at := COALESCE(p_enrolled_at, (now() AT TIME ZONE 'Europe/Paris')::date);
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
    billing_days, start_date, renewal_date, status, is_current,
    discount_type, discount_value, discount_fcfa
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
    v_discount_fcfa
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

-- 7. Recreate private.exec_update_learner_record keeping enrollment start_date synced even after completion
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
        WHEN v_new_plan_id IS NOT NULL AND is_settled AND v_curr_kind <> 'completion' THEN GREATEST(0, v_new_plan_price - discount_fcfa)
        WHEN v_new_plan_id IS NOT NULL AND NOT is_settled THEN LEAST(paid_amount_fcfa, GREATEST(0, v_new_plan_price - discount_fcfa))
        ELSE amount_fcfa
      END,
      paid_amount_fcfa = CASE
        WHEN v_new_plan_id IS NOT NULL AND is_settled AND v_curr_kind <> 'completion' THEN GREATEST(0, v_new_plan_price - discount_fcfa)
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
      billing_days = GREATEST(1, LEAST(730, (v_next_renewal_date - v_next_start_date))),
      status = CASE v_next_status
        WHEN 'churn'::public.learner_status THEN 'cancelled'::public.subscription_status
        WHEN 'paused'::public.learner_status THEN 'paused'::public.subscription_status
        ELSE 'active'::public.subscription_status
      END
    WHERE id = v_curr_sub_id;

    -- Keep original enrollment row synchronized when enrolled_at or renewal_date is edited after a completion
    IF v_curr_kind <> 'enrollment' AND (p_enrolled_at IS NOT NULL OR p_renewal_date IS NOT NULL) THEN
      UPDATE public.subscriptions
      SET
        start_date = COALESCE(p_enrolled_at, start_date),
        renewal_date = CASE
          WHEN v_curr_kind = 'completion' AND p_renewal_date IS NOT NULL THEN p_renewal_date
          ELSE renewal_date
        END,
        billing_days = GREATEST(
          1,
          LEAST(
            730,
            (
              (CASE WHEN v_curr_kind = 'completion' AND p_renewal_date IS NOT NULL THEN p_renewal_date ELSE renewal_date END)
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

-- 8. Recreate SECURITY INVOKER public wrappers & grants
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
  p_actor_name text DEFAULT 'Dialektos Staff',
  p_discount_type text DEFAULT 'none',
  p_discount_value numeric DEFAULT 0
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
    p_payment_mode, p_paid_amount_fcfa, p_second_payment_due_date, p_notes, p_actor_name,
    p_discount_type, p_discount_value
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

REVOKE EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric),
  public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric),
  public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text)
TO authenticated, service_role;

-- 9. Reconcile Kabran-Blé Max-Elie's existing enrollment subscription dates
UPDATE public.subscriptions
SET start_date = '2026-11-03',
    renewal_date = '2027-02-01',
    billing_days = 90
WHERE id = 'dd05d02a-20f2-4e9b-a693-4ec2579b0c2b'
  AND learner_id = '3a73c37c-fe8f-485c-a64d-498ef02ee095'
  AND kind = 'enrollment';
