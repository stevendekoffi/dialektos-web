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
