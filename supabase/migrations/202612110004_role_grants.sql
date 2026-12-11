-- Migration 004: Explicit least-privilege table, view, and RPC grants
-- Ensures authenticated (subject to RLS) and service_role can access public objects
-- while revoking anonymous/public table access.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- 1. Revoke default privileges from PUBLIC and anon on all tables & views
REVOKE ALL ON TABLE
  public.profiles,
  public.plans,
  public.teachers,
  public.teacher_payment_methods,
  public.learners,
  public.subscriptions,
  public.learner_events,
  public.learners_overview
FROM PUBLIC, anon;

-- 2. Grant DML on tables to authenticated (enforced by RLS) & service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.plans,
  public.teachers,
  public.teacher_payment_methods,
  public.learners,
  public.subscriptions,
  public.learner_events
TO authenticated, service_role;

-- 3. Grant SELECT on security_invoker view
GRANT SELECT ON TABLE public.learners_overview TO authenticated, service_role;

-- 4. Lock RPC execution to authenticated & service_role
REVOKE EXECUTE ON FUNCTION
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text),
  public.renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text),
  public.record_installment_completion(uuid, date, text),
  public.replace_teacher_payment_methods(uuid, jsonb)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.enroll_learner(text, text, public.cefr_level, uuid, text, public.learner_status, text, uuid, date, date, public.payment_mode, bigint, date, text, text),
  public.renew_learner_subscription(uuid, integer, uuid, date, public.payment_mode, bigint, date, text, text),
  public.record_installment_completion(uuid, date, text),
  public.replace_teacher_payment_methods(uuid, jsonb)
TO authenticated, service_role;
