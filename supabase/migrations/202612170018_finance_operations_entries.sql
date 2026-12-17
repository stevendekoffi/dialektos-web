-- Migration 018: Finance Operations ledger (Other Income & Tracked Expenses)
-- with strict permission-gated RLS policies.

CREATE TABLE IF NOT EXISTS public.finance_operations_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow text NOT NULL CHECK (flow IN ('income', 'expense')),
  category text NOT NULL CHECK (char_length(trim(category)) BETWEEN 1 AND 80),
  amount_fcfa bigint NOT NULL CHECK (amount_fcfa > 0),
  entry_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Europe/Paris')::date),
  counterparty text NOT NULL DEFAULT '',
  payment_method text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS finance_ops_entry_date_idx
  ON public.finance_operations_entries (entry_date DESC, flow, created_at DESC);

CREATE INDEX IF NOT EXISTS finance_ops_category_idx
  ON public.finance_operations_entries (flow, category);

DROP TRIGGER IF EXISTS set_finance_operations_entries_updated_at
  ON public.finance_operations_entries;

CREATE TRIGGER set_finance_operations_entries_updated_at
  BEFORE UPDATE ON public.finance_operations_entries
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.finance_operations_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS finance_ops_select_policy ON public.finance_operations_entries;
DROP POLICY IF EXISTS finance_ops_insert_policy ON public.finance_operations_entries;
DROP POLICY IF EXISTS finance_ops_update_policy ON public.finance_operations_entries;
DROP POLICY IF EXISTS finance_ops_delete_policy ON public.finance_operations_entries;

CREATE POLICY finance_ops_select_policy
  ON public.finance_operations_entries
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.has_permission('finance:read'))
    OR (SELECT private.has_permission('finance_ops:read'))
    OR (SELECT private.has_permission('finance_ops:write'))
  );

CREATE POLICY finance_ops_insert_policy
  ON public.finance_operations_entries
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.has_permission('finance_ops:write')));

CREATE POLICY finance_ops_update_policy
  ON public.finance_operations_entries
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.has_permission('finance_ops:write')))
  WITH CHECK ((SELECT private.has_permission('finance_ops:write')));

CREATE POLICY finance_ops_delete_policy
  ON public.finance_operations_entries
  FOR DELETE
  TO authenticated
  USING ((SELECT private.has_permission('finance_ops:write')));

REVOKE ALL ON TABLE public.finance_operations_entries FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.finance_operations_entries TO authenticated, service_role;
