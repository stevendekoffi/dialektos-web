-- Migration 027: Teacher Payroll rates, payout metadata on finance_operations_entries,
-- and finance_ops read access on action_reports.

CREATE TABLE IF NOT EXISTS public.teacher_action_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  task_type text NOT NULL CHECK (
    task_type IN ('call', 'live_session', 'workout', 'weekend_activity', 'unit_test')
  ),
  rate_fcfa bigint NOT NULL DEFAULT 0 CHECK (rate_fcfa >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_action_rates_teacher_task_unique UNIQUE (teacher_id, task_type)
);

CREATE INDEX IF NOT EXISTS teacher_action_rates_teacher_id_idx
  ON public.teacher_action_rates (teacher_id);

DROP TRIGGER IF EXISTS set_teacher_action_rates_updated_at
  ON public.teacher_action_rates;

CREATE TRIGGER set_teacher_action_rates_updated_at
  BEFORE UPDATE ON public.teacher_action_rates
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.teacher_action_rates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.teacher_action_rates FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.teacher_action_rates TO authenticated, service_role;

DROP POLICY IF EXISTS teacher_action_rates_select_policy ON public.teacher_action_rates;
DROP POLICY IF EXISTS teacher_action_rates_insert_policy ON public.teacher_action_rates;
DROP POLICY IF EXISTS teacher_action_rates_update_policy ON public.teacher_action_rates;
DROP POLICY IF EXISTS teacher_action_rates_delete_policy ON public.teacher_action_rates;

CREATE POLICY teacher_action_rates_select_policy
  ON public.teacher_action_rates
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('finance:read'))
    OR (SELECT private.has_permission('finance_ops:read'))
    OR (SELECT private.has_permission('finance_ops:write'))
  );

CREATE POLICY teacher_action_rates_insert_policy
  ON public.teacher_action_rates
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('finance_ops:write')));

CREATE POLICY teacher_action_rates_update_policy
  ON public.teacher_action_rates
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('finance_ops:write')))
  WITH CHECK ((SELECT private.has_permission('finance_ops:write')));

CREATE POLICY teacher_action_rates_delete_policy
  ON public.teacher_action_rates
  FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('finance_ops:write')));

-- Extend finance_operations_entries for Teacher Payouts & Transaction Fees
ALTER TABLE public.finance_operations_entries
  ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payout_period text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS base_payout_fcfa bigint NULL,
  ADD COLUMN IF NOT EXISTS transaction_fees_fcfa bigint NOT NULL DEFAULT 0;

DO $$ BEGIN
  ALTER TABLE public.finance_operations_entries
    ADD CONSTRAINT finance_ops_base_payout_non_negative
    CHECK (base_payout_fcfa IS NULL OR base_payout_fcfa >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.finance_operations_entries
    ADD CONSTRAINT finance_ops_tx_fees_non_negative
    CHECK (transaction_fees_fcfa >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS finance_ops_teacher_payout_idx
  ON public.finance_operations_entries (teacher_id, entry_date DESC)
  WHERE teacher_id IS NOT NULL;

-- Allow Finance Operations staff to read action_reports when computing Teacher Payroll
DROP POLICY IF EXISTS action_reports_select_policy ON public.action_reports;

CREATE POLICY action_reports_select_policy
  ON public.action_reports FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('operations:read'))
    OR (SELECT private.has_permission('finance_ops:read'))
    OR (SELECT private.has_permission('finance_ops:write'))
    OR teacher_id = (SELECT private.current_teacher_id())
    OR learner_id = (SELECT private.current_learner_id())
  );
