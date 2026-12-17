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
  "Marketing",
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
