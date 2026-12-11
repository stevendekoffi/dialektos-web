-- Migration 009: Replace unassigned record variable in private.exec_update_learner_record with explicit nullable scalars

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

  SELECT id
  INTO v_curr_sub_id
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

    UPDATE public.subscriptions
    SET
      plan_id = COALESCE(v_new_plan_id, plan_id),
      amount_fcfa = CASE WHEN v_new_plan_id IS NOT NULL THEN v_new_plan_price ELSE amount_fcfa END,
      paid_amount_fcfa = CASE WHEN v_new_plan_id IS NOT NULL AND is_settled THEN v_new_plan_price ELSE paid_amount_fcfa END,
      renewal_date = COALESCE(p_renewal_date, renewal_date),
      start_date = CASE WHEN p_enrolled_at IS NOT NULL AND kind = 'enrollment' THEN p_enrolled_at ELSE start_date END,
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
