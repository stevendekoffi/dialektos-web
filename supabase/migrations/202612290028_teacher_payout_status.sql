-- Migration 028: Add payout_status ('pending' | 'paid') to finance_operations_entries
-- so queued teacher payouts do not hit expenses or Net Cashflow until marked Paid.

ALTER TABLE public.finance_operations_entries
  ADD COLUMN IF NOT EXISTS payout_status text NOT NULL DEFAULT 'paid';

DO $$ BEGIN
  ALTER TABLE public.finance_operations_entries
    ADD CONSTRAINT finance_ops_payout_status_check
    CHECK (payout_status IN ('pending', 'paid'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS finance_ops_pending_payouts_idx
  ON public.finance_operations_entries (entry_date DESC, created_at DESC)
  WHERE payout_status = 'pending';
