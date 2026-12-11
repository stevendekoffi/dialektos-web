-- Migration 002: Triggers and atomic RPC functions

-- 1. Generic updated_at trigger
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_teachers_updated_at
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_teacher_payment_methods_updated_at
  BEFORE UPDATE ON public.teacher_payment_methods
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_learners_updated_at
  BEFORE UPDATE ON public.learners
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 2. Auth -> Profile sync trigger (role always defaults to 'learner'; metadata is untrusted)
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, job_title)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), ''),
    lower(trim(NEW.email)),
    'learner'::public.user_role,
    ''
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 3. Prevent non-admin users from escalating their own role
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

  IF current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR (SELECT auth.role()) = 'service_role' THEN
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

CREATE TRIGGER guard_profiles_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.guard_profile_role_change();

-- 4. Automatic audit log for learner status / CEFR level updates
CREATE OR REPLACE FUNCTION private.log_learner_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_actor_name text := COALESCE(
    NULLIF(current_setting('app.actor_name', true), ''),
    'Hannah Richter'
  );
  v_actor_id uuid := (SELECT auth.uid());
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (NEW.id, 'status_change', OLD.status::text, NEW.status::text, v_actor_id, v_actor_name);
  END IF;

  IF OLD.english_level IS DISTINCT FROM NEW.english_level THEN
    INSERT INTO public.learner_events (learner_id, type, from_value, to_value, actor_id, actor_name)
    VALUES (NEW.id, 'level_change', OLD.english_level::text, NEW.english_level::text, v_actor_id, v_actor_name);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER log_learners_changes
  AFTER UPDATE ON public.learners
  FOR EACH ROW EXECUTE FUNCTION private.log_learner_changes();

-- 5. Transactional enrollment RPC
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
  p_actor_name text DEFAULT 'Hannah Richter'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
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
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Hannah Richter');
BEGIN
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
    full_name,
    email,
    company_name,
    country_code,
    english_level,
    status,
    teacher_id,
    enrolled_at,
    notes,
    created_by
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
    learner_id,
    plan_id,
    kind,
    payment_mode,
    amount_fcfa,
    paid_amount_fcfa,
    remaining_amount_fcfa,
    second_payment_due_date,
    is_settled,
    billing_days,
    start_date,
    renewal_date,
    status,
    is_current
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

-- 6. Transactional subscription renewal RPC
CREATE OR REPLACE FUNCTION public.renew_learner_subscription(
  p_learner_id uuid,
  p_days integer,
  p_plan_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_payment_mode public.payment_mode DEFAULT 'full',
  p_paid_amount_fcfa bigint DEFAULT NULL,
  p_second_payment_due_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_actor_name text DEFAULT 'Hannah Richter'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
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
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Hannah Richter');
BEGIN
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
    learner_id,
    plan_id,
    kind,
    payment_mode,
    amount_fcfa,
    paid_amount_fcfa,
    remaining_amount_fcfa,
    second_payment_due_date,
    is_settled,
    billing_days,
    start_date,
    renewal_date,
    status,
    is_current,
    note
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

-- 7. Transactional installment completion settlement RPC
CREATE OR REPLACE FUNCTION public.record_installment_completion(
  p_learner_id uuid,
  p_payment_date date DEFAULT NULL,
  p_actor_name text DEFAULT 'Hannah Richter'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_pending record;
  v_paid_on date := COALESCE(p_payment_date, (now() AT TIME ZONE 'Europe/Paris')::date);
  v_settled_amount bigint;
  v_was_current boolean;
  v_new_sub_id uuid;
  v_actor text := COALESCE(NULLIF(trim(p_actor_name), ''), 'Hannah Richter');
BEGIN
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
    learner_id,
    plan_id,
    kind,
    payment_mode,
    amount_fcfa,
    paid_amount_fcfa,
    remaining_amount_fcfa,
    second_payment_due_date,
    is_settled,
    billing_days,
    start_date,
    renewal_date,
    status,
    is_current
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

-- 8. Transactional teacher payment methods replacement RPC
CREATE OR REPLACE FUNCTION public.replace_teacher_payment_methods(
  p_teacher_id uuid,
  p_methods jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.teachers WHERE id = p_teacher_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher not found.' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.teacher_payment_methods
  WHERE teacher_id = p_teacher_id;

  IF p_methods IS NOT NULL AND jsonb_array_length(p_methods) > 0 THEN
    INSERT INTO public.teacher_payment_methods (teacher_id, method, phone_number)
    SELECT
      p_teacher_id,
      (elem ->> 'method')::public.payment_method_type,
      trim(elem ->> 'phoneNumber')
    FROM jsonb_array_elements(p_methods) AS elem;
  END IF;
END;
$$;
