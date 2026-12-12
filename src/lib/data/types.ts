import type { CefrLevel } from "@/lib/domain/cefr";
import type { DiscountType, PaymentMethod } from "@/lib/domain/payment-methods";
import type { LearnerStatus, SubscriptionStatus } from "@/lib/domain/status";
import type { LearnerFilters } from "@/lib/validation/filters";
import type { TeacherFilters, TeacherStatus } from "@/lib/validation/teacher";

export interface Plan {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceAmount: number;
  currency: string;
  billingPeriodDays: number;
  sessionsPerMonth: number;
  isActive: boolean;
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  countryCode: string;
}

export interface TeacherPaymentMethod {
  method: PaymentMethod;
  phoneNumber: string;
}

export interface Teacher {
  id: string;
  profileId: string | null;
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  countryCode: string;
  classesTaught: CefrLevel[];
  paymentMethods: TeacherPaymentMethod[];
  specialties: string[];
  status: TeacherStatus;
}

export type SubscriptionKind = "enrollment" | "renewal" | "completion";
export type PaymentMode = "full" | "installment";

export interface Subscription {
  id: string;
  learnerId: string;
  planId: string;
  planName: string;
  planSlug: string;
  amountFcfa: number;
  paymentMode: PaymentMode;
  paidAmountFcfa: number;
  remainingAmountFcfa: number;
  secondPaymentDueDate: string | null;
  isSettled: boolean;
  kind: SubscriptionKind;
  billingDays: number;
  startDate: string;
  renewalDate: string;
  status: SubscriptionStatus;
  isCurrent?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  discountFcfa?: number;
  createdAt: string;
}

export type LearnerEventType =
  | "status_change"
  | "level_change"
  | "plan_change"
  | "renewal"
  | "note";

export interface LearnerEvent {
  id: string;
  learnerId: string;
  type: LearnerEventType;
  fromValue: string | null;
  toValue: string | null;
  actorName: string;
  createdAt: string;
}

export interface LearnerOverview {
  id: string;
  profileId: string | null;
  fullName: string;
  email: string;
  companyId: string | null;
  companyName: string | null;
  countryCode: string;
  englishLevel: CefrLevel;
  status: LearnerStatus;
  teacherId: string | null;
  teacherName: string | null;
  planId: string;
  planSlug: string;
  planName: string;
  renewalDate: string;
  nextPaymentDate: string;
  nextPaymentType: "completion" | "renewal";
  daysLeft: number;
  pendingCompletionFcfa: number;
  pendingCompletionDueDate: string | null;
  enrolledAt: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LearnerDetail extends LearnerOverview {
  subscriptions: Subscription[];
  events: LearnerEvent[];
}

export interface LearnerStatusCounts {
  all: number;
  active: number;
  paused: number;
  churn: number;
  urgent: number;
  expired: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface CreateLearnerInput {
  fullName: string;
  email: string;
  englishLevel: CefrLevel;
  planId: string;
  countryCode: string;
  status: LearnerStatus;
  companyName?: string | null;
  teacherId?: string | null;
  enrolledAt?: string;
  renewalDate: string;
  paymentMode?: PaymentMode;
  paidAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  notes?: string;
}

export type UpdateLearnerInput = Partial<CreateLearnerInput>;

export interface RenewSubscriptionInput {
  days: number;
  planId?: string;
  startDate?: string;
  paymentMode?: PaymentMode;
  paidAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  note?: string;
}

export interface CreatePlanInput {
  name: string;
  description?: string;
  priceAmount: number;
  billingPeriodDays: number;
  sessionsPerMonth: number;
  isActive?: boolean;
}

export type UpdatePlanInput = Partial<CreatePlanInput>;

export interface FinanceTransaction {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  planId: string;
  planName: string;
  planSlug: string;
  kind: SubscriptionKind;
  amountFcfa: number;
  billingDays: number;
  date: string; // YYYY-MM-DD (startDate)
  renewalDate: string;
}

export interface MonthlyFinancePoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Dec 2026"
  enrollmentRevenue: number;
  renewalRevenue: number;
  totalRevenue: number;
  transactionCount: number;
}

export interface PlanRevenueBreakdown {
  planId: string;
  planName: string;
  revenue: number;
  count: number;
}

export interface ScheduledRenewalItem {
  itemType: "renewal" | "completion";
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  planId: string;
  planName: string;
  planSlug: string;
  amountFcfa: number;
  renewalDate: string;
  daysLeft: number;
  status: LearnerStatus;
}

export interface FinanceSummary {
  totalRevenue: number;
  previousPeriodRevenue: number;
  revenueChangePct: number | null;
  enrollmentRevenue: number;
  enrollmentCount: number;
  renewalRevenue: number;
  renewalCount: number;
  completionRevenue: number;
  completionCount: number;
  dueCompletionsCount: number;
  dueCompletionsRevenue: number;
  scheduledRenewals: ScheduledRenewalItem[];
  scheduledRenewalsRevenue: number;
  scheduledAndCompletions: ScheduledRenewalItem[];
  scheduledAndCompletionsRevenue: number;
  expiredUnpaid: ScheduledRenewalItem[];
  expiredUnpaidRevenue: number;
  transactions: FinanceTransaction[];
  monthlyTrend: MonthlyFinancePoint[];
  planBreakdown: PlanRevenueBreakdown[];
}

export interface CreateTeacherInput {
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  countryCode: string;
  classesTaught: CefrLevel[];
  paymentMethods: TeacherPaymentMethod[];
  status: TeacherStatus;
}

export type UpdateTeacherInput = Partial<CreateTeacherInput>;

export interface TeacherDetail extends Teacher {
  assignedLearners: LearnerOverview[];
}

export interface TeacherRepository {
  list(filters: TeacherFilters): Promise<PaginatedResult<Teacher>>;
  get(id: string): Promise<TeacherDetail | null>;
  create(input: CreateTeacherInput): Promise<Teacher>;
  update(id: string, input: UpdateTeacherInput): Promise<Teacher>;
  changeStatus(id: string, status: TeacherStatus): Promise<Teacher>;
  remove(id: string): Promise<void>;
}

export interface LearnerRepository {
  list(filters: LearnerFilters): Promise<PaginatedResult<LearnerOverview>>;
  counts(
    filters?: Omit<LearnerFilters, "status" | "page" | "size" | "sortField" | "sortDir">
  ): Promise<LearnerStatusCounts>;
  get(id: string): Promise<LearnerDetail | null>;
  create(input: CreateLearnerInput, actorName?: string): Promise<LearnerOverview>;
  update(
    id: string,
    input: UpdateLearnerInput,
    actorName?: string
  ): Promise<LearnerOverview>;
  changeStatus(
    id: string,
    status: LearnerStatus,
    actorName?: string
  ): Promise<LearnerOverview>;
  renewSubscription(
    id: string,
    input: RenewSubscriptionInput,
    actorName?: string
  ): Promise<LearnerOverview>;
  recordCompletion(
    learnerId: string,
    paymentDate?: string,
    actorName?: string
  ): Promise<LearnerOverview>;
  remove(id: string): Promise<void>;
  exportRows(
    filters: Omit<LearnerFilters, "page" | "size">
  ): Promise<LearnerOverview[]>;
  listPlans(): Promise<Plan[]>;
  createPlan(input: CreatePlanInput): Promise<Plan>;
  updatePlan(id: string, input: UpdatePlanInput): Promise<Plan>;
  updatePlanPrice(id: string, priceAmount: number): Promise<Plan>;
  listCompanies(): Promise<Company[]>;
  listTeachers(): Promise<Teacher[]>;
  listCountries(): Promise<string[]>;
}
