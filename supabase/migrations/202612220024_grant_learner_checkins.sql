-- Migration 024: Grant authenticated & service_role CRUD privileges on public.learner_checkins
-- (RLS policies remain enforced on every operation)

REVOKE ALL ON TABLE public.learner_checkins FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_checkins TO authenticated, service_role;
