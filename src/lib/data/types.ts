import type { CefrLevel } from "@/lib/domain/cefr";
import type { ClassTimePeriod } from "@/lib/domain/classes";
import type { FinanceOperationFlow } from "@/lib/domain/finance-ops";
import type { ActionTaskType, CallSubtype } from "@/lib/domain/operations";
import type { DiscountType, PaymentMethod } from "@/lib/domain/payment-methods";
import type { LearnerStatus, SubscriptionStatus } from "@/lib/domain/status";
import type { LearnerFilters } from "@/lib/validation/filters";
import type { FinanceOperationFilters } from "@/lib/validation/finance";
import type { OperationFilters } from "@/lib/validation/operations";
import type { ProgressReportFilters } from "@/lib/validation/progress-report";
import type {
  AttendanceFilters,
  AttendanceStatus,
} from "@/lib/validation/attendance";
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
  cyclePauseDays?: number;
  startDate: string;
  renewalDate: string;
  status: SubscriptionStatus;
  isCurrent?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  discountFcfa?: number;
  cefrLevel?: CefrLevel | null;
  note?: string;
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
  phoneCountryCode?: string;
  phoneNumber?: string;
  companyId: string | null;
  companyName: string | null;
  countryCode: string;
  englishLevel: CefrLevel;
  status: LearnerStatus;
  teacherId: string | null;
  teacherName: string | null;
  classId?: string | null;
  className?: string | null;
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
  churnedAt?: string | null;
  pausedAt?: string | null;
  pauseDays?: number | null;
  pauseUntil?: string | null;
  frozenDaysLeft?: number | null;
  frozenSecondPaymentDaysLeft?: number | null;
  pauseDaysLeft?: number | null;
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
  phoneCountryCode?: string;
  phoneNumber?: string;
  englishLevel: CefrLevel;
  planId: string;
  countryCode: string;
  status: LearnerStatus;
  companyName?: string | null;
  teacherId?: string | null;
  classId?: string | null;
  enrolledAt?: string;
  renewalDate: string;
  paymentMode?: PaymentMode;
  paidAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  churnedAt?: string | null;
  pausedAt?: string | null;
  pauseDays?: number | null;
  pauseUntil?: string | null;
  notes?: string;
}

export type UpdateLearnerInput = Partial<CreateLearnerInput>;

export interface PauseLearnerInput {
  pausedAt?: string;
  pauseDays?: number;
  pauseUntil?: string;
  note?: string;
}

export interface ResumeLearnerInput {
  resumeDate?: string;
  frozenDaysOverride?: number;
  frozenSecondPaymentDaysOverride?: number | null;
  note?: string;
}

export interface ChurnLearnerInput {
  churnDate?: string;
  note?: string;
}

export interface RenewSubscriptionInput {
  days: number;
  planId?: string;
  englishLevel?: CefrLevel;
  startDate?: string;
  paymentMode?: PaymentMode;
  paidAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  note?: string;
}

export interface UpdateSubscriptionInput {
  learnerId: string;
  planId?: string;
  cefrLevel?: CefrLevel | null;
  startDate: string;
  renewalDate: string;
  paidAmountFcfa: number;
  remainingAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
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
  kind: SubscriptionKind | "other_income";
  paymentMode?: PaymentMode;
  amountFcfa: number;
  remainingAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  discountFcfa?: number;
  cefrLevel?: CefrLevel | null;
  billingDays: number;
  date: string; // YYYY-MM-DD (startDate)
  renewalDate: string;
  note?: string;
  category?: string;
  counterparty?: string;
  paymentMethod?: string;
}

export interface MonthlyFinancePoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Dec 2026"
  enrollmentRevenue: number;
  renewalRevenue: number;
  otherIncomeRevenue?: number;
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
  otherIncomeRevenue: number;
  otherIncomeCount: number;
  expenseTotalFcfa: number;
  expenseCount: number;
  netCashflowFcfa: number;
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

export interface FinanceOperationEntry {
  id: string;
  flow: FinanceOperationFlow;
  category: string;
  amountFcfa: number;
  entryDate: string;
  counterparty: string;
  paymentMethod: string;
  note: string;
  teacherId?: string | null;
  payoutPeriod?: string;
  basePayoutFcfa?: number | null;
  transactionFeesFcfa?: number;
  payoutStatus?: PayoutStatus;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type PayoutStatus = "pending" | "paid";

export interface CreateFinanceOperationInput {
  flow: FinanceOperationFlow;
  category: string;
  amountFcfa: number;
  entryDate: string;
  counterparty?: string;
  paymentMethod?: string;
  note?: string;
  teacherId?: string | null;
  payoutPeriod?: string;
  basePayoutFcfa?: number | null;
  transactionFeesFcfa?: number;
  payoutStatus?: PayoutStatus;
}

export type UpdateFinanceOperationInput = Partial<CreateFinanceOperationInput>;

export interface FinanceOperationsListResult {
  items: FinanceOperationEntry[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
  incomeTotalFcfa: number;
  expenseTotalFcfa: number;
  categories: string[];
}

export interface TeacherActionRate {
  teacherId: string;
  taskType: ActionTaskType;
  rateFcfa: number;
  updatedAt: string;
}

export interface PayrollTeacherSummary {
  id: string;
  fullName: string;
  email: string;
  status: TeacherStatus;
  paymentMethods: TeacherPaymentMethod[];
}

export interface PayrollActionItem {
  id: string;
  actionDate: string;
  taskType: ActionTaskType;
  callSubtype: CallSubtype | null;
  participantLabel: string;
  cefrLevel: CefrLevel | null;
  topicComment: string;
  totalScore: number | null;
  maxScore: number | null;
}

export interface TeacherPayrollData {
  teachers: PayrollTeacherSummary[];
  selectedTeacher: PayrollTeacherSummary | null;
  rates: Record<ActionTaskType, number>;
  actionCounts: Record<ActionTaskType, number>;
  actions: PayrollActionItem[];
  teacherPayouts: FinanceOperationEntry[];
  pendingPayouts: FinanceOperationEntry[];
}

export interface SaveTeacherRatesInput {
  teacherId: string;
  rates: Array<{
    taskType: ActionTaskType;
    rateFcfa: number;
  }>;
}

export interface RecordTeacherPayoutInput {
  teacherId: string;
  teacherName: string;
  payoutPeriod: string;
  entryDate: string;
  basePayoutFcfa: number;
  totalPaidOutFcfa: number;
  payoutStatus?: PayoutStatus;
  paymentMethod?: string;
  note?: string;
  rates?: Array<{
    taskType: ActionTaskType;
    rateFcfa: number;
  }>;
}

export interface MarkTeacherPayoutPaidInput {
  id: string;
  basePayoutFcfa: number;
  totalPaidOutFcfa: number;
  entryDate: string;
  paymentMethod?: string;
  note?: string;
}

export interface TeacherPayrollRepository {
  getTeacherPayrollData(params: {
    teacherId?: string;
    from: string;
    to: string;
  }): Promise<TeacherPayrollData>;
  saveTeacherRates(
    input: SaveTeacherRatesInput
  ): Promise<Record<ActionTaskType, number>>;
  recordTeacherPayout(
    input: RecordTeacherPayoutInput,
    actorName?: string
  ): Promise<FinanceOperationEntry>;
  markTeacherPayoutPaid(
    input: MarkTeacherPayoutPaidInput
  ): Promise<FinanceOperationEntry>;
}

export interface FinanceOperationsRepository {
  list(filters: FinanceOperationFilters): Promise<FinanceOperationsListResult>;
  listAvailablePeriods(): Promise<{ years: string[]; months: string[] }>;
  exportRows(
    filters: Omit<FinanceOperationFilters, "page" | "size">
  ): Promise<FinanceOperationEntry[]>;
  create(
    input: CreateFinanceOperationInput,
    actorName?: string
  ): Promise<FinanceOperationEntry>;
  update(
    id: string,
    input: UpdateFinanceOperationInput
  ): Promise<FinanceOperationEntry>;
  remove(id: string): Promise<void>;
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
  pauseLearner(
    id: string,
    input: PauseLearnerInput,
    actorName?: string
  ): Promise<LearnerOverview>;
  resumeLearner(
    id: string,
    input: ResumeLearnerInput,
    actorName?: string
  ): Promise<LearnerOverview>;
  churnLearner(
    id: string,
    input: ChurnLearnerInput,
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
  updateSubscription(
    subscriptionId: string,
    input: UpdateSubscriptionInput,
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

export interface ActionReport {
  id: string;
  actionDate: string; // YYYY-MM-DD
  taskType: ActionTaskType;
  callSubtype: CallSubtype | null;
  teacherId: string | null;
  teacherName: string;
  learnerId: string | null;
  participantLabel: string;
  cefrLevel: CefrLevel | null;
  topicComment: string;
  grammarScore: number | null;
  lexicalScore: number | null;
  pronunciationScore: number | null;
  fluencyScore: number | null;
  dictationScore: number | null;
  readingPronunciationScore: number | null;
  totalScore: number | null;
  maxScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OperationsSummary {
  totalActions: number;
  callCount: number;
  liveSessionCount: number;
  workoutCount: number;
  weekendActivityCount: number;
  unitTestCount: number;
  avgCallPct: number | null;
  avgUnitTestScore: number | null;
  uniqueTeachersCount: number;
  uniqueParticipantsCount: number;
}

export interface OperationTeacherOption {
  id: string;
  fullName: string;
  status: TeacherStatus;
}

export interface OperationLearnerOption {
  id: string;
  fullName: string;
  englishLevel: CefrLevel;
  status: LearnerStatus;
}

export interface OperationsOptions {
  teachers: OperationTeacherOption[];
  learners: OperationLearnerOption[];
}

export interface CreateActionReportInput {
  actionDate: string;
  taskType: ActionTaskType;
  callSubtype?: CallSubtype | null;
  teacherId?: string | null;
  learnerId?: string | null;
  participantLabel: string;
  cefrLevel?: CefrLevel | null;
  topicComment?: string;
  grammarScore?: number | null;
  lexicalScore?: number | null;
  pronunciationScore?: number | null;
  fluencyScore?: number | null;
  dictationScore?: number | null;
  readingPronunciationScore?: number | null;
  unitTestScore?: number | null;
}

export type UpdateActionReportInput = Partial<CreateActionReportInput>;

export interface ProgressCriteriaAverage {
  key: "grammarScore" | "lexicalScore" | "pronunciationScore" | "fluencyScore";
  label: string;
  shortLabel: string;
  avgScore: number | null;
  maxScore: 2.5 | 5;
  count: number;
}

export interface ConversationTrackMetrics {
  scale: 10 | 20;
  label: string;
  callCount: number;
  gradedCount: number;
  avgScore: number | null;
  maxScore: 10 | 20;
  criteria: ProgressCriteriaAverage[];
  cohortLevelLabel: string;
  cohortAvgScore: number | null;
  cohortCallCount: number;
}

export interface DictationProgressMetrics {
  callCount: number;
  gradedCount: number;
  avgScore: number | null;
  maxScore: 10;
  avgDictationScore: number | null;
  avgReadingPronunciationScore: number | null;
}

export interface WeakUnitTestItem {
  id: string;
  actionDate: string;
  topicComment: string;
  score: number;
  maxScore: 50;
  cefrLevel: CefrLevel | null;
  teacherName: string;
}

export interface CohortBenchmark {
  level: CefrLevel;
  maxScore: 10 | 20;
  avgScore: number | null;
  callCount: number;
}

export interface LearnerProgressReport {
  learnerId: string;
  learnerName: string;
  currentLevel: CefrLevel;
  filters: ProgressReportFilters;
  callsLast30Days: {
    total: number;
    conversations: number;
    dictations: number;
  };
  timeframeCalls: {
    total: number;
    conversations: number;
    dictations: number;
  };
  hasTransitionedAcrossScales: boolean;
  trackA: ConversationTrackMetrics;
  trackB: ConversationTrackMetrics;
  currentCohortBenchmark: CohortBenchmark;
  dictation: DictationProgressMetrics;
  unitTests: {
    takenCount: number;
    gradedCount: number;
    avgScore: number | null;
    maxScore: 50;
    weakestTests: WeakUnitTestItem[];
  };
  weekendActivitiesCount: number;
  workoutsCount: number;
  liveSessionsCount: number;
  liveSessionsAttendance: {
    totalSessions: number;
    attendedCount: number;
    absentCount: number;
  };
}

export interface LiveSessionAttendanceEntry {
  id: string;
  learnerId: string;
  learnerName: string;
  status: AttendanceStatus;
}

export interface LiveSessionAttendance {
  id: string;
  sessionDate: string; // YYYY-MM-DD
  cefrLevel: CefrLevel;
  classId?: string | null;
  classLabel: string;
  topic: string;
  teacherId: string | null;
  teacherName: string;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  entries: LiveSessionAttendanceEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveAttendanceInput {
  sessionDate: string;
  cefrLevel: CefrLevel;
  classId?: string | null;
  classLabel?: string;
  topic?: string;
  teacherId?: string | null;
  entries: Array<{
    learnerId: string;
    status: AttendanceStatus;
  }>;
}

export interface AttendanceListResult extends PaginatedResult<LiveSessionAttendance> {
  totalSessions: number;
  totalPresentMarks: number;
  totalAbsentMarks: number;
  totalExcusedMarks: number;
}

export interface AttendanceRepository {
  list(filters: AttendanceFilters): Promise<AttendanceListResult>;
  listAvailablePeriods(): Promise<{ years: string[]; months: string[] }>;
  get(id: string): Promise<LiveSessionAttendance | null>;
  create(input: SaveAttendanceInput): Promise<LiveSessionAttendance>;
  update(
    id: string,
    input: SaveAttendanceInput
  ): Promise<LiveSessionAttendance>;
  remove(id: string): Promise<void>;
}

export interface OperationsRepository {
  list(filters: OperationFilters): Promise<PaginatedResult<ActionReport>>;
  getSummary(filters: OperationFilters): Promise<OperationsSummary>;
  listAvailablePeriods(): Promise<{ years: string[]; months: string[] }>;
  listOptions(): Promise<OperationsOptions>;
  create(input: CreateActionReportInput): Promise<ActionReport>;
  update(id: string, input: UpdateActionReportInput): Promise<ActionReport>;
  remove(id: string): Promise<void>;
  exportRows(filters: Omit<OperationFilters, "page" | "size">): Promise<ActionReport[]>;
  getLearnerProgressReport(
    learnerId: string,
    filters: ProgressReportFilters
  ): Promise<LearnerProgressReport | null>;
}

export interface ClassScheduleSlot {
  id?: string;
  dayOfWeek: number; // 1 = Monday .. 7 = Sunday
  teacherId: string | null;
  teacherName: string;
  timePeriod: ClassTimePeriod | null;
  sessionTime: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  isIndividual: boolean;
  individualLearnerId: string | null;
  individualLearnerName: string | null;
  cefrLevel: CefrLevel | null;
  sessionsPerWeek: number;
  timePeriod: ClassTimePeriod | null;
  sessionTime: string;
  isActive: boolean;
  schedules: ClassScheduleSlot[];
  enrolledLearners: Array<{
    id: string;
    fullName: string;
    englishLevel: CefrLevel;
    status: LearnerStatus;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface SaveClassInput {
  name: string;
  isIndividual: boolean;
  individualLearnerId?: string | null;
  cefrLevel?: CefrLevel | null;
  sessionsPerWeek: number;
  timePeriod?: ClassTimePeriod | null;
  sessionTime?: string;
  isActive?: boolean;
  schedules: Array<{
    dayOfWeek: number;
    teacherId?: string | null;
    timePeriod?: ClassTimePeriod | null;
    sessionTime?: string;
  }>;
}

export interface ClassRepository {
  list(filters?: { activeOnly?: boolean }): Promise<SchoolClass[]>;
  get(id: string): Promise<SchoolClass | null>;
  create(input: SaveClassInput): Promise<SchoolClass>;
  update(id: string, input: SaveClassInput): Promise<SchoolClass>;
  remove(id: string): Promise<void>;
}

export type CheckinUrgency =
  | "completed"
  | "overdue"
  | "due_today"
  | "approaching"
  | "upcoming";

export interface LearnerCheckin {
  id: string;
  learnerId: string;
  subscriptionId: string;
  milestoneDay: number; // 30, 60, 90, 120, 150, 180
  dueDate: string; // YYYY-MM-DD
  checkedInDate: string; // YYYY-MM-DD
  note: string;
  actorName: string;
  createdAt: string;
}

export interface LearnerCheckinMilestoneState {
  milestoneDay: number;
  subscriptionId: string;
  dueDate: string;
  daysUntilDue: number;
  urgency: CheckinUrgency;
  completedCheckin: LearnerCheckin | null;
}

export interface LearnerCheckinBoardItem {
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  englishLevel: CefrLevel;
  planName: string;
  classId: string | null;
  className: string | null;
  teacherId: string | null;
  teacherName: string | null;
  subscriptionId: string;
  cycleStartDate: string;
  cyclePauseDays: number;
  milestoneDay: number;
  dueDate: string;
  daysUntilDue: number;
  urgency: Exclude<CheckinUrgency, "upcoming" | "completed">;
}

export interface CompletedCheckinBoardItem extends LearnerCheckin {
  learnerName: string;
  learnerEmail: string;
  englishLevel: CefrLevel;
  className: string | null;
  teacherName: string | null;
}

export interface CheckinBoardData {
  dueItems: LearnerCheckinBoardItem[];
  completedItems: CompletedCheckinBoardItem[];
  counts: {
    dueTotal: number;
    milestone30: number;
    milestone60: number;
    milestone90Plus: number;
    completedTotal: number;
  };
}

export interface MarkCheckinInput {
  learnerId: string;
  subscriptionId: string;
  milestoneDay: number;
  dueDate: string;
  checkedInDate?: string;
  note?: string;
}

export interface BulkMarkCheckinsInput {
  items: Array<{
    learnerId: string;
    subscriptionId: string;
    milestoneDay: number;
    dueDate: string;
  }>;
  checkedInDate?: string;
  note?: string;
}

export interface CheckinRepository {
  getBoardData(): Promise<CheckinBoardData>;
  listByLearner(learnerId: string): Promise<LearnerCheckin[]>;
  markCheckedIn(
    input: MarkCheckinInput,
    actorName: string
  ): Promise<LearnerCheckin>;
  markManyCheckedIn(
    input: BulkMarkCheckinsInput,
    actorName: string
  ): Promise<LearnerCheckin[]>;
  undoCheckin(checkinId: string): Promise<void>;
}
