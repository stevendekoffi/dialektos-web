import type { ActionTaskType } from "@/lib/domain/operations";

export const FINANCE_OPERATION_FLOWS = ["income", "expense"] as const;
export type FinanceOperationFlow = (typeof FINANCE_OPERATION_FLOWS)[number];

export const FINANCE_INCOME_PRESETS = [
  "Translation",
  "Interpretation",
  "Books",
] as const;

export const FINANCE_EXPENSE_PRESETS = [
  "Rent",
  "Internet",
  "Utility",
  "Office Supply",
  "Salary / Stipend",
  "Teacher Payout",
  "Marketing",
] as const;

export const TEACHER_PAYOUT_CATEGORY = "Teacher Payout";

export const PAYROLL_TASK_ORDER: readonly ActionTaskType[] = [
  "live_session",
  "call",
  "workout",
  "weekend_activity",
  "unit_test",
] as const;

export const DEFAULT_CHECKED_PAYROLL_TASKS: readonly ActionTaskType[] = [
  "live_session",
  "call",
] as const;

export const FINANCE_CUSTOM_OPTION = "__custom__";

export const FINANCE_PAYMENT_METHODS = [
  "Cash",
  "OM",
  "MoMo",
  "Wave",
  "Djamo",
  "Bank Transfer",
  "Card",
  "Other",
] as const;

export function getPresetsForFlow(flow: FinanceOperationFlow): readonly string[] {
  return flow === "income" ? FINANCE_INCOME_PRESETS : FINANCE_EXPENSE_PRESETS;
}

export function computePayoutTransactionFees(
  basePayoutFcfa: number | null | undefined,
  totalPaidOutFcfa: number
): number {
  if (basePayoutFcfa == null || !Number.isFinite(basePayoutFcfa)) {
    return 0;
  }
  const safeBase = Math.max(0, Math.round(basePayoutFcfa));
  const safeTotal = Math.max(0, Math.round(totalPaidOutFcfa));
  return Math.max(0, safeTotal - safeBase);
}
