export const CEFR_LEVELS = ["A1", "A2", "B1", "B1+", "B2", "C1"] as const;

export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const CEFR_LABELS: Record<CefrLevel, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  "B1+": "Intermediate+",
  B2: "Upper-Int",
  C1: "Advanced",
};

export const CEFR_ORDER: Record<CefrLevel, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  "B1+": 4,
  B2: 5,
  C1: 6,
};

export function formatCefrLabel(level: CefrLevel): string {
  return `${level} ${CEFR_LABELS[level]}`;
}
