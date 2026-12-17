-- Migration 016: Pause freeze/countdown lifecycle, Churn date & return tracking,
-- Learner phone number (with country calling code), and 30-day default for 2nd installment.

-- 1. Extend public.learners with phone + pause + churn tracking columns
ALTER TABLE public.learners
  ADD COLUMN IF NOT EXISTS phone_country_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS churned_at date,
  ADD COLUMN IF NOT EXISTS paused_at date,
  ADD COLUMN IF NOT EXISTS pause_days integer CHECK (pause_days IS NULL OR pause_days BETWEEN 1 AND 730),
  ADD COLUMN IF NOT EXISTS pause_until date,
  ADD COLUMN IF NOT EXISTS frozen_days_left integer,
  ADD COLUMN IF NOT EXISTS frozen_second_payment_days_left integer;

-- Backfill churned_at for any existing churned learners
UPDATE public.learners
SET churned_at = COALESCE(churned_at, (updated_at AT TIME ZONE 'Europe/Paris')::date)
WHERE status = 'churn'::public.learner_status
  AND churned_at IS NULL;

-- Backfill paused_at / frozen days for any existing paused learners
UPDATE public.learners l
SET
  paused_at = COALESCE(l.paused_at, (l.updated_at AT TIME ZONE 'Europe/Paris')::date),
  pause_days = COALESCE(l.pause_days, 14),
  pause_until = COALESCE(l.pause_until, COALESCE(l.paused_at, (l.updated_at AT TIME ZONE 'Europe/Paris')::date) + COALESCE(l.pause_days, 14)),
  frozen_days_left = COALESCE(
    l.frozen_days_left,
    (ls.renewal_date - COALESCE(l.paused_at, (l.updated_at AT TIME ZONE 'Europe/Paris')::date))::integer
  ),
  frozen_second_payment_days_left = COALESCE(
    l.frozen_second_payment_days_left,
    CASE
      WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
      THEN (ls.pending_completion_due_date - COALESCE(l.paused_at, (l.updated_at AT TIME ZONE 'Europe/Paris')::date))::integer
      ELSE NULL
    END
  )
FROM public.learner_schedules ls
WHERE ls.learner_id = l.id
  AND l.status = 'paused'::public.learner_status
  AND l.paused_at IS NULL;

-- 2. Recreate learners_overview with phone, churned_at, pause state, and frozen days_left
DROP VIEW IF EXISTS public.learners_overview;

CREATE OR REPLACE VIEW public.learners_overview
WITH (security_invoker = true)
AS
SELECT
  l.id,
  l.profile_id,
  l.full_name,
  l.email,
  l.phone_country_code,
  l.phone_number,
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
  CASE
    WHEN l.status = 'churn'::public.learner_status THEN 0
    WHEN l.status = 'paused'::public.learner_status AND l.frozen_days_left IS NOT NULL
      THEN l.frozen_days_left
    ELSE (
      COALESCE(
        CASE
          WHEN ls.pending_completion_fcfa > 0 AND ls.pending_completion_due_date IS NOT NULL
          THEN ls.pending_completion_due_date
          ELSE NULL
        END,
        ls.renewal_date
      ) - (now() AT TIME ZONE 'Europe/Paris')::date
    )::integer
  END AS days_left,
  ls.pending_completion_fcfa,
  ls.pending_completion_due_date,
  l.enrolled_at,
  l.churned_at,
  l.paused_at,
  l.pause_days,
  l.pause_until,
  l.frozen_days_left,
  l.frozen_second_payment_days_left,
  CASE
    WHEN l.status = 'paused'::public.learner_status AND l.pause_until IS NOT NULL
      THEN (l.pause_until - (now() AT TIME ZONE 'Europe/Paris')::date)::integer
    ELSE NULL
  END AS pause_days_left,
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

-- 3. Drop old signatures before recreating enroll / update / renew functions
DROP FUNCTION IF EXISTS public.enroll_learner(
  text, text, public.cefr_level, uuid, text, public.learner_status,
  text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric
);
DROP FUNCTION IF EXISTS private.exec_enroll_learner(
  text, text, public.cefr_level, uuid, text, public.learner_status,
  text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric
);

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
  -- Always default 2nd installment to +30 days when not settled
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
    v_frozen_days := (v_renewal_date - v_paused_at)::integer;
    IF NOT v_is_settled AND v_due_date IS NOT NULL THEN
      v_frozen_2nd_days := (v_due_date - v_paused_at)::integer;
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
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RETURN private.exec_enroll_learner(
    p_full_name, p_email, p_english_level, p_plan_id, p_country_code,
    p_status, p_company_name, p_teacher_id, p_enrolled_at, p_renewal_date,
    p_payment_mode, p_paid_amount_fcfa, p_second_payment_due_date, p_notes, p_actor_name,
    p_discount_type, p_discount_value, p_phone_country_code, p_phone_number,
    p_churned_at, p_paused_at, p_pause_days, p_pause_until
  );
END;
$$;

-- 4. Dedicated Pause, Resume, and Churn RPCs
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
    -- Preserve already-frozen days if re-pausing an already paused learner; otherwise compute from renewal_date
    IF v_learner.status = 'paused'::public.learner_status AND v_learner.frozen_days_left IS NOT NULL THEN
      v_frozen_days := v_learner.frozen_days_left;
      v_frozen_2nd_days := v_learner.frozen_second_payment_days_left;
    ELSE
      v_frozen_days := (v_current_sub.renewal_date - v_paused_at)::integer;
      IF NOT v_current_sub.is_settled AND v_current_sub.remaining_amount_fcfa > 0 AND v_current_sub.second_payment_due_date IS NOT NULL THEN
        v_frozen_2nd_days := (v_current_sub.second_payment_due_date - v_paused_at)::integer;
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
    'Paused for ' || v_pause_days::text || ' days (' || v_paused_at::text || ' to ' || v_pause_until::text || '); froze ' ||
      v_frozen_days::text || ' subscription days' ||
      CASE WHEN v_frozen_2nd_days IS NOT NULL
           THEN ' & ' || v_frozen_2nd_days::text || ' days for 2nd installment'
           ELSE ''
      END ||
      CASE WHEN v_note <> '' THEN ' — ' || v_note ELSE '' END,
    (SELECT auth.uid()),
    v_actor
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.pause_learner(
  p_learner_id uuid,
  p_paused_at date DEFAULT NULL,
  p_pause_days integer DEFAULT NULL,
  p_pause_until date DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.exec_pause_learner(
    p_learner_id, p_paused_at, p_pause_days, p_pause_until, p_note, p_actor_name
  );
END;
$$;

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
      billing_days = GREATEST(1, LEAST(730, COALESCE((v_next_renewal - start_date)::integer, billing_days))),
      second_payment_due_date = CASE
        WHEN NOT is_settled AND remaining_amount_fcfa > 0 THEN v_next_2nd_due
        ELSE second_payment_due_date
      END
    WHERE id = v_current_sub.id;

    -- Keep original enrollment row renewal_date aligned if current sub was a completion row
    IF v_current_sub.kind = 'completion'::public.subscription_kind THEN
      UPDATE public.subscriptions
      SET
        renewal_date = v_next_renewal,
        billing_days = GREATEST(1, LEAST(730, COALESCE((v_next_renewal - start_date)::integer, billing_days)))
      WHERE id = (
        SELECT id
        FROM public.subscriptions
        WHERE learner_id = p_learner_id AND kind = 'enrollment'::public.subscription_kind
        ORDER BY created_at DESC
        LIMIT 1
      );
    END IF;

    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      v_current_sub.renewal_date::text,
      'Resumed from pause on ' || v_resume_date::text || ' (+' || v_frozen_days::text || ' frozen days; renewal ' || v_next_renewal::text || ')' ||
        CASE WHEN v_next_2nd_due IS NOT NULL THEN '; 2nd payment due ' || v_next_2nd_due::text ELSE '' END ||
        CASE WHEN v_note <> '' THEN ' — ' || v_note ELSE '' END,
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
    churned_at = NULL,
    paused_at = NULL,
    pause_days = NULL,
    pause_until = NULL,
    frozen_days_left = NULL,
    frozen_second_payment_days_left = NULL
  WHERE id = p_learner_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_learner(
  p_learner_id uuid,
  p_resume_date date DEFAULT NULL,
  p_frozen_days_override integer DEFAULT NULL,
  p_frozen_second_payment_days_override integer DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.exec_resume_learner(
    p_learner_id, p_resume_date, p_frozen_days_override,
    p_frozen_second_payment_days_override, p_note, p_actor_name
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.exec_churn_learner(
  p_learner_id uuid,
  p_churn_date date DEFAULT NULL,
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
  v_churn_date date := COALESCE(p_churn_date, v_today);
  v_note text := COALESCE(trim(p_note), '');
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Dialektos Staff');
BEGIN
  PERFORM private.assert_learners_write();

  PERFORM 1 FROM public.learners WHERE id = p_learner_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.actor_name', v_actor, true);

  UPDATE public.learners
  SET
    status = 'churn'::public.learner_status,
    churned_at = v_churn_date,
    paused_at = NULL,
    pause_days = NULL,
    pause_until = NULL,
    frozen_days_left = NULL,
    frozen_second_payment_days_left = NULL
  WHERE id = p_learner_id;

  UPDATE public.subscriptions
  SET status = 'cancelled'::public.subscription_status
  WHERE learner_id = p_learner_id AND is_current = true;

  INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
  VALUES (
    p_learner_id,
    'note'::public.learner_event_type,
    NULL,
    'Churned on ' || v_churn_date::text || CASE WHEN v_note <> '' THEN ' — ' || v_note ELSE '' END,
    (SELECT auth.uid()),
    v_actor
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.churn_learner(
  p_learner_id uuid,
  p_churn_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Dialektos Staff'
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.exec_churn_learner(p_learner_id, p_churn_date, p_note, p_actor_name);
END;
$$;

-- 5. Update update_learner_record to support phone, churned_at, pause, and churn-return audit
DROP FUNCTION IF EXISTS public.update_learner_record(
  uuid, text, text, public.cefr_level, text, public.learner_status,
  text, boolean, uuid, boolean, date, date, uuid, text, text
);
DROP FUNCTION IF EXISTS private.exec_update_learner_record(
  uuid, text, text, public.cefr_level, text, public.learner_status,
  text, boolean, uuid, boolean, date, date, uuid, text, text
);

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

  -- Status-specific lifecycle metadata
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
        v_next_frozen_days := (COALESCE(p_renewal_date, v_curr_sub.renewal_date) - v_next_paused_at)::integer;
        IF NOT v_curr_sub.is_settled AND v_curr_sub.remaining_amount_fcfa > 0 AND v_curr_sub.second_payment_due_date IS NOT NULL THEN
          v_next_frozen_2nd_days := (v_curr_sub.second_payment_due_date - v_next_paused_at)::integer;
        ELSE
          v_next_frozen_2nd_days := NULL;
        END IF;
      END IF;
    END IF;
  ELSE
    -- Active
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

    -- If resuming from pause directly via Edit Learner without manually overriding renewal_date, apply frozen shift
    IF v_existing.status = 'paused'::public.learner_status
       AND v_next_status = 'active'::public.learner_status
       AND (p_renewal_date IS NULL OR p_renewal_date = v_curr_sub.renewal_date)
       AND v_existing.frozen_days_left IS NOT NULL THEN
      v_next_renewal_date := v_today + v_existing.frozen_days_left;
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
        THEN v_today + v_existing.frozen_second_payment_days_left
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
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.exec_update_learner_record(
    p_learner_id, p_full_name, p_email, p_english_level, p_country_code,
    p_status, p_company_name, p_set_company, p_teacher_id, p_set_teacher,
    p_enrolled_at, p_renewal_date, p_plan_id, p_notes, p_actor_name,
    p_phone_country_code, p_phone_number, p_set_phone,
    p_churned_at, p_paused_at, p_pause_days, p_pause_until
  );
END;
$$;

-- 6. Update exec_renew_learner_subscription: 30d default 2nd installment + clear churn/pause + log churn return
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
  v_prev_level public.cefr_level;
  v_prev_status public.learner_status;
  v_prev_churned_at date;
  v_prev_frozen_days integer;
  v_next_level public.cefr_level;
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

  SELECT english_level, status, churned_at, frozen_days_left
  INTO v_prev_level, v_prev_status, v_prev_churned_at, v_prev_frozen_days
  FROM public.learners
  WHERE id = p_learner_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learner not found.' USING ERRCODE = 'P0002';
  END IF;

  v_next_level := COALESCE(p_english_level, v_prev_level);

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
  IF v_prev_status = 'paused'::public.learner_status AND v_prev_frozen_days IS NOT NULL AND v_prev_frozen_days > 0 AND (p_start_date IS NULL OR p_start_date = v_today) THEN
    v_base_date := v_payment_date + v_prev_frozen_days;
  ELSIF p_start_date IS NOT NULL AND p_start_date <> v_today THEN
    v_base_date := v_payment_date;
  ELSIF v_prev_status <> 'churn'::public.learner_status AND v_current_sub.renewal_date IS NOT NULL AND v_current_sub.renewal_date >= v_payment_date THEN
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
  -- Always default 2nd installment to +30 days
  v_due_date := CASE
    WHEN NOT v_is_settled THEN COALESCE(p_second_payment_due_date, v_payment_date + 30)
    ELSE NULL
  END;

  PERFORM set_config('app.actor_name', v_actor, true);

  IF v_prev_status = 'churn'::public.learner_status THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (
      p_learner_id,
      'note'::public.learner_event_type,
      COALESCE(v_prev_churned_at::text, v_payment_date::text),
      'Returned from churn (was churned on ' || COALESCE(v_prev_churned_at::text, v_payment_date::text) || ')',
      (SELECT auth.uid()),
      v_actor
    );
  END IF;

  UPDATE public.learners
  SET
    status = 'active'::public.learner_status,
    english_level = v_next_level,
    churned_at = NULL,
    paused_at = NULL,
    pause_days = NULL,
    pause_until = NULL,
    frozen_days_left = NULL,
    frozen_second_payment_days_left = NULL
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
    discount_type, discount_value, discount_fcfa, cefr_level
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
    v_discount_fcfa,
    v_next_level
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

-- 7. Grants (revoke from PUBLIC & anon; allow authenticated & service_role)
REVOKE EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric, text, text, date, date, integer, date),
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric, text, text, date, date, integer, date),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text, text, text, boolean, date, date, integer, date),
  public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text, text, text, boolean, date, date, integer, date),
  private.exec_pause_learner(uuid, date, integer, date, text, text),
  public.pause_learner(uuid, date, integer, date, text, text),
  private.exec_resume_learner(uuid, date, integer, integer, text, text),
  public.resume_learner(uuid, date, integer, integer, text, text),
  private.exec_churn_learner(uuid, date, text, text),
  public.churn_learner(uuid, date, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  private.exec_enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric, text, text, date, date, integer, date),
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text, text, numeric, text, text, date, date, integer, date),
  private.exec_update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text, text, text, boolean, date, date, integer, date),
  public.update_learner_record(uuid, text, text, public.cefr_level, text, public.learner_status, text, boolean, uuid, boolean, date, date, uuid, text, text, text, text, boolean, date, date, integer, date),
  private.exec_pause_learner(uuid, date, integer, date, text, text),
  public.pause_learner(uuid, date, integer, date, text, text),
  private.exec_resume_learner(uuid, date, integer, integer, text, text),
  public.resume_learner(uuid, date, integer, integer, text, text),
  private.exec_churn_learner(uuid, date, text, text),
  public.churn_learner(uuid, date, text, text)
TO authenticated, service_role;
