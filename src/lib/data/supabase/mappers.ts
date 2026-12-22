import type { Tables } from "@/lib/supabase/database.types";
import type {
  LearnerEvent,
  LearnerEventType,
  LearnerOverview,
  PaymentMode,
  Plan,
  Subscription,
  SubscriptionKind,
  Teacher,
  TeacherPaymentMethod,
} from "@/lib/data/types";
import type { CefrLevel } from "@/lib/domain/cefr";
import type { DiscountType, PaymentMethod } from "@/lib/domain/payment-methods";
import type { LearnerStatus, SubscriptionStatus } from "@/lib/domain/status";

export function mapPlanRow(row: Tables<"plans">): Plan {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    priceAmount: Number(row.price_fcfa),
    currency: row.currency,
    billingPeriodDays: row.billing_period_days,
    sessionsPerMonth: row.calls_per_month,
    isActive: row.is_active,
  };
}

export function mapOverviewRow(row: Tables<"learners_overview">): LearnerOverview {
  const renewalDate = (row.renewal_date ?? "").slice(0, 10);
  const pendingCompletionFcfa = Number(row.pending_completion_fcfa ?? 0);
  const pendingCompletionDueDate = row.pending_completion_due_date
    ? row.pending_completion_due_date.slice(0, 10)
    : null;
  const nextPaymentType: "completion" | "renewal" =
    row.next_payment_type === "completion" ||
    (pendingCompletionFcfa > 0 && pendingCompletionDueDate)
      ? "completion"
      : "renewal";
  const nextPaymentDate =
    (row.next_payment_date ?? "").slice(0, 10) ||
    (nextPaymentType === "completion" && pendingCompletionDueDate
      ? pendingCompletionDueDate
      : renewalDate);

  return {
    id: row.id ?? "",
    profileId: row.profile_id,
    fullName: row.full_name ?? "",
    email: row.email ?? "",
    phoneCountryCode: row.phone_country_code ?? "",
    phoneNumber: row.phone_number ?? "",
    companyId: null,
    companyName: row.company_name,
    countryCode: (row.country_code ?? "").trim().toUpperCase(),
    englishLevel: (row.english_level ?? "B1") as CefrLevel,
    status: (row.status ?? "active") as LearnerStatus,
    teacherId: row.teacher_id,
    teacherName: row.teacher_name,
    classId: row.class_id ?? null,
    className: row.class_name ?? null,
    planId: row.plan_id ?? "",
    planSlug: row.plan_slug ?? "",
    planName: row.plan_name ?? "",
    renewalDate,
    nextPaymentDate,
    nextPaymentType,
    daysLeft: Number(row.days_left ?? 0),
    pendingCompletionFcfa,
    pendingCompletionDueDate,
    enrolledAt: (row.enrolled_at ?? "").slice(0, 10),
    churnedAt: row.churned_at ? row.churned_at.slice(0, 10) : null,
    pausedAt: row.paused_at ? row.paused_at.slice(0, 10) : null,
    pauseDays: row.pause_days ?? null,
    pauseUntil: row.pause_until ? row.pause_until.slice(0, 10) : null,
    frozenDaysLeft: row.frozen_days_left ?? null,
    frozenSecondPaymentDaysLeft: row.frozen_second_payment_days_left ?? null,
    pauseDaysLeft: row.pause_days_left ?? null,
    notes: row.notes ?? "",
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

export function mapTeacherRow(
  row: Tables<"teachers">,
  paymentMethodRows: Tables<"teacher_payment_methods">[]
): Teacher {
  const paymentMethods: TeacherPaymentMethod[] = paymentMethodRows.map((pm) => ({
    method: pm.method as PaymentMethod,
    phoneNumber: pm.phone_number,
  }));

  return {
    id: row.id,
    profileId: row.profile_id,
    fullName: row.full_name,
    email: row.email,
    phoneCountryCode: row.phone_country_code,
    phoneNumber: row.phone_number,
    countryCode: row.country_code.trim().toUpperCase(),
    classesTaught: (row.classes_taught ?? []) as CefrLevel[],
    paymentMethods,
    specialties: row.specialties ?? [],
    status: row.status,
  };
}

export function mapSubscriptionRow(
  row: Tables<"subscriptions">,
  plan?: { name: string; slug: string } | null
): Subscription {
  return {
    id: row.id,
    learnerId: row.learner_id,
    planId: row.plan_id,
    planName: plan?.name ?? "",
    planSlug: plan?.slug ?? "",
    amountFcfa: Number(row.amount_fcfa),
    paymentMode: row.payment_mode as PaymentMode,
    paidAmountFcfa: Number(row.paid_amount_fcfa),
    remainingAmountFcfa: Number(row.remaining_amount_fcfa),
    secondPaymentDueDate: row.second_payment_due_date
      ? row.second_payment_due_date.slice(0, 10)
      : null,
    isSettled: row.is_settled,
    kind: row.kind as SubscriptionKind,
    billingDays: row.billing_days,
    cyclePauseDays: Number(row.cycle_pause_days ?? 0),
    startDate: row.start_date.slice(0, 10),
    renewalDate: row.renewal_date.slice(0, 10),
    status: row.status as SubscriptionStatus,
    isCurrent: row.is_current,
    discountType: (row.discount_type ?? "none") as DiscountType,
    discountValue: Number(row.discount_value ?? 0),
    discountFcfa: Number(row.discount_fcfa ?? 0),
    cefrLevel: (row.cefr_level ?? null) as CefrLevel | null,
    note: row.note ?? "",
    createdAt: row.created_at,
  };
}

export function mapEventRow(row: Tables<"learner_events">): LearnerEvent {
  const mappedType: LearnerEventType =
    row.type === "completion" ? "renewal" : row.type;

  return {
    id: row.id,
    learnerId: row.learner_id,
    type: mappedType,
    fromValue: row.from_value,
    toValue: row.to_value,
    actorName: row.actor_name,
    createdAt: row.created_at,
  };
}

export function sanitizePostgrestOrTerm(raw: string): string {
  return raw
    .replace(/[,()]/g, " ")
    .replace(/[\\%_]/g, (ch) => `\\${ch}`)
    .trim();
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function slugifyPlanName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "plan"
  );
}
