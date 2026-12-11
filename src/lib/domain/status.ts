export const LEARNER_STATUSES = ["active", "paused", "churn"] as const;

export type LearnerStatus = (typeof LEARNER_STATUSES)[number];

export const LEARNER_STATUS_LABELS: Record<LearnerStatus, string> = {
  active: "Active",
  paused: "Paused",
  churn: "Churn",
};

export const SUBSCRIPTION_STATUSES = [
  "active",
  "paused",
  "cancelled",
  "expired",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
