export const PAYMENT_METHODS = [
  "Cash",
  "OM",
  "MoMo",
  "Wave",
  "Djamo",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: "Cash",
  OM: "OM (Orange Money)",
  MoMo: "MoMo (MTN Mobile Money)",
  Wave: "Wave",
  Djamo: "Djamo",
};

export function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(amount))} FCFA`;
}

/**
 * Returns the default 1st installment amount in FCFA for a 2-installment schedule:
 * - Booster+: 110 000 FCFA (when plan price exceeds 110 000 FCFA)
 * - Booster: 100 000 FCFA (when plan price exceeds 100 000 FCFA)
 * - Other plans: 50% of plan price
 */
export function getDefaultFirstInstallmentFcfa(
  plan:
    | {
        slug: string;
        name: string;
        priceAmount: number;
      }
    | null
    | undefined
): number {
  if (!plan) return 0;
  const slug = plan.slug.trim().toLowerCase();
  const name = plan.name.trim().toLowerCase();

  if ((slug === "booster-plus" || name === "booster+") && plan.priceAmount > 110000) {
    return 110000;
  }
  if ((slug === "booster" || name === "booster") && plan.priceAmount > 100000) {
    return 100000;
  }

  return Math.round(plan.priceAmount / 2);
}

export type DiscountType = "none" | "fixed" | "percent";

/**
 * Computes discount and net payable amount in FCFA from a fixed amount or percentage.
 */
export function computeDiscountBreakdown(
  listPriceFcfa: number,
  discountType: DiscountType = "none",
  discountValue: number = 0
): { discountFcfa: number; netPriceFcfa: number } {
  const safePrice = Math.max(0, Math.round(listPriceFcfa));
  const rawVal = Number.isFinite(Number(discountValue))
    ? Math.max(0, Number(discountValue))
    : 0;

  let discountFcfa = 0;
  if (discountType === "fixed") {
    discountFcfa = Math.min(safePrice, Math.round(rawVal));
  } else if (discountType === "percent") {
    const pct = Math.min(100, rawVal);
    discountFcfa = Math.min(safePrice, Math.round((safePrice * pct) / 100));
  }

  return {
    discountFcfa,
    netPriceFcfa: Math.max(0, safePrice - discountFcfa),
  };
}
