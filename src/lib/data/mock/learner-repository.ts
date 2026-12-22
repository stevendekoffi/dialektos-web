import { addDays, differenceInCalendarDays, formatISO, parseISO } from "date-fns";
import { CEFR_ORDER } from "@/lib/domain/cefr";
import { getCountryName } from "@/lib/domain/countries";
import {
  computeDiscountBreakdown,
  getDefaultFirstInstallmentFcfa,
} from "@/lib/domain/payment-methods";
import {
  addDaysToIso,
  getDaysLeft,
  getDefaultInstallmentDelayDays,
  getTodayIsoInParis,
} from "@/lib/domain/renewal";
import type { LearnerStatus } from "@/lib/domain/status";
import type {
  ChurnLearnerInput,
  Company,
  CreateLearnerInput,
  CreatePlanInput,
  LearnerDetail,
  LearnerOverview,
  LearnerRepository,
  LearnerStatusCounts,
  PaginatedResult,
  PauseLearnerInput,
  Plan,
  RenewSubscriptionInput,
  ResumeLearnerInput,
  Subscription,
  Teacher,
  UpdateLearnerInput,
  UpdatePlanInput,
  UpdateSubscriptionInput,
} from "@/lib/data/types";
import type { LearnerFilters } from "@/lib/validation/filters";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

function toOverview(learner: LearnerDetail): LearnerOverview {
  const pendingSub = learner.subscriptions.find(
    (s) => !s.isSettled && s.remainingAmountFcfa > 0
  );
  const pendingCompletionFcfa = pendingSub?.remainingAmountFcfa ?? 0;
  const pendingCompletionDueDate = pendingSub?.secondPaymentDueDate ?? null;
  const nextPaymentType: "completion" | "renewal" =
    pendingCompletionFcfa > 0 && pendingCompletionDueDate
      ? "completion"
      : "renewal";
  const nextPaymentDate =
    nextPaymentType === "completion" && pendingCompletionDueDate
      ? pendingCompletionDueDate
      : learner.renewalDate;
  const daysLeft =
    learner.status === "churn"
      ? 0
      : learner.status === "paused" &&
          learner.frozenDaysLeft !== undefined &&
          learner.frozenDaysLeft !== null
        ? learner.frozenDaysLeft
        : getDaysLeft(nextPaymentDate);
  const pauseDaysLeft =
    learner.status === "paused" && learner.pauseUntil
      ? getDaysLeft(learner.pauseUntil)
      : null;

  return {
    id: learner.id,
    profileId: learner.profileId,
    fullName: learner.fullName,
    email: learner.email,
    phoneCountryCode: learner.phoneCountryCode ?? "",
    phoneNumber: learner.phoneNumber ?? "",
    companyId: learner.companyId,
    companyName: learner.companyName,
    countryCode: learner.countryCode,
    englishLevel: learner.englishLevel,
    status: learner.status,
    teacherId: learner.teacherId,
    teacherName: learner.teacherName,
    classId: learner.classId ?? null,
    className: learner.className ?? null,
    planId: learner.planId,
    planSlug: learner.planSlug,
    planName: learner.planName,
    renewalDate: learner.renewalDate,
    nextPaymentDate,
    nextPaymentType,
    daysLeft,
    pendingCompletionFcfa,
    pendingCompletionDueDate,
    enrolledAt: learner.enrolledAt,
    churnedAt: learner.churnedAt ?? null,
    pausedAt: learner.pausedAt ?? null,
    pauseDays: learner.pauseDays ?? null,
    pauseUntil: learner.pauseUntil ?? null,
    frozenDaysLeft: learner.frozenDaysLeft ?? null,
    frozenSecondPaymentDaysLeft: learner.frozenSecondPaymentDaysLeft ?? null,
    pauseDaysLeft,
    notes: learner.notes,
    createdAt: learner.createdAt,
    updatedAt: learner.updatedAt,
  };
}

function matchesBaseFilters(
  learner: LearnerOverview,
  filters: Pick<LearnerFilters, "q" | "level" | "plan" | "country" | "renewal">
): boolean {
  if (filters.q) {
    const query = filters.q.toLowerCase();
    const matchesQuery =
      learner.fullName.toLowerCase().includes(query) ||
      learner.email.toLowerCase().includes(query) ||
      (learner.companyName?.toLowerCase().includes(query) ?? false);
    if (!matchesQuery) return false;
  }
  if (filters.level && learner.englishLevel !== filters.level) {
    return false;
  }
  if (
    filters.plan &&
    learner.planSlug !== filters.plan &&
    learner.planId !== filters.plan
  ) {
    return false;
  }
  if (
    filters.country &&
    learner.countryCode.toUpperCase() !== filters.country.toUpperCase()
  ) {
    return false;
  }
  if (filters.renewal) {
    if (learner.status !== "active") return false;
    if (filters.renewal === "urgent" && (learner.daysLeft < 0 || learner.daysLeft > 7)) {
      return false;
    }
    if (filters.renewal === "expired" && learner.daysLeft >= 0) {
      return false;
    }
    if (filters.renewal === "normal" && learner.daysLeft <= 7) {
      return false;
    }
  }
  return true;
}

function sortLearners(
  items: LearnerOverview[],
  sortField: LearnerFilters["sortField"],
  sortDir: LearnerFilters["sortDir"]
): LearnerOverview[] {
  const factor = sortDir === "asc" ? 1 : -1;
  const collator = new Intl.Collator("en", {
    numeric: true,
    sensitivity: "base",
  });

  return [...items].sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case "name":
        comparison = collator.compare(a.fullName, b.fullName);
        break;
      case "email":
        comparison = collator.compare(a.email, b.email);
        break;
      case "english_level":
        comparison = CEFR_ORDER[a.englishLevel] - CEFR_ORDER[b.englishLevel];
        break;
      case "plan":
        comparison = collator.compare(a.planName, b.planName);
        break;
      case "days_left":
        comparison = a.daysLeft - b.daysLeft;
        break;
      case "enrolled_at":
        comparison = a.enrolledAt.localeCompare(b.enrolledAt);
        if (comparison === 0) {
          comparison = a.createdAt.localeCompare(b.createdAt);
        }
        break;
      case "country_code":
        comparison = collator.compare(
          getCountryName(a.countryCode),
          getCountryName(b.countryCode)
        );
        break;
      case "status":
        comparison = collator.compare(a.status, b.status);
        break;
    }
    if (comparison === 0) {
      comparison = collator.compare(a.fullName, b.fullName);
    }
    return comparison * factor;
  });
}

export function createMockLearnerRepository(
  customStore?: MockStore
): LearnerRepository {
  const store = customStore ?? getSharedMockStore();

  return {
    async list(
      filters: LearnerFilters
    ): Promise<PaginatedResult<LearnerOverview>> {
      const filtered = store.learners
        .map(toOverview)
        .filter((item) => {
          if (!matchesBaseFilters(item, filters)) return false;
          if (filters.status && item.status !== filters.status) return false;
          return true;
        });

      const sorted = sortLearners(
        filtered,
        filters.sortField,
        filters.sortDir
      );

      const total = sorted.length;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);
      const start = (safePage - 1) * filters.size;
      const items = sorted.slice(start, start + filters.size);

      return {
        items,
        total,
        page: safePage,
        size: filters.size,
        totalPages,
      };
    },

    async counts(
      filters?: Omit<
        LearnerFilters,
        "status" | "page" | "size" | "sortField" | "sortDir"
      >
    ): Promise<LearnerStatusCounts> {
      const matching = store.learners
        .map(toOverview)
        .filter((item) => (filters ? matchesBaseFilters(item, filters) : true));

      let active = 0;
      let paused = 0;
      let churn = 0;
      let urgent = 0;
      let expired = 0;

      for (const item of matching) {
        if (item.status === "active") {
          active += 1;
          if (item.daysLeft < 0) expired += 1;
          else if (item.daysLeft <= 7) urgent += 1;
        } else if (item.status === "paused") paused += 1;
        else if (item.status === "churn") churn += 1;
      }

      return {
        all: matching.length,
        active,
        paused,
        churn,
        urgent,
        expired,
      };
    },

    async get(id: string): Promise<LearnerDetail | null> {
      const found = store.learners.find((l) => l.id === id);
      if (!found) return null;
      const pendingSub = found.subscriptions.find(
        (s) => !s.isSettled && s.remainingAmountFcfa > 0
      );
      const pendingCompletionFcfa = pendingSub?.remainingAmountFcfa ?? 0;
      const pendingCompletionDueDate = pendingSub?.secondPaymentDueDate ?? null;
      const nextPaymentType: "completion" | "renewal" =
        pendingCompletionFcfa > 0 && pendingCompletionDueDate
          ? "completion"
          : "renewal";
      const nextPaymentDate =
        nextPaymentType === "completion" && pendingCompletionDueDate
          ? pendingCompletionDueDate
          : found.renewalDate;
      return {
        ...found,
        nextPaymentDate,
        nextPaymentType,
        daysLeft: getDaysLeft(nextPaymentDate),
        pendingCompletionFcfa,
        pendingCompletionDueDate,
        subscriptions: [...found.subscriptions],
        events: [...found.events],
      };
    },

    async create(
      input: CreateLearnerInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (store.learners.some((l) => l.email.toLowerCase() === normalizedEmail)) {
        throw new Error("A learner with this email address already exists.");
      }

      const plan =
        store.plans.find((p) => p.id === input.planId) ?? store.plans[0];
      const trimmedCompany = input.companyName?.trim() || null;
      const matchedCompany = trimmedCompany
        ? (store.companies.find(
            (c) => c.name.toLowerCase() === trimmedCompany.toLowerCase()
          ) ?? null)
        : null;
      const teacher = input.teacherId
        ? (store.teachers.find((t) => t.id === input.teacherId) ?? null)
        : null;

      const id = `lrn-${crypto.randomUUID().slice(0, 8)}`;
      const todayIso = getTodayIsoInParis();
      const enrolledAt = input.enrolledAt?.trim() || todayIso;
      const nowIso = new Date().toISOString();
      const billingDays = Math.max(
        1,
        differenceInCalendarDays(
          parseISO(input.renewalDate),
          parseISO(enrolledAt)
        ) || plan.billingPeriodDays
      );

      const discountType = input.discountType ?? "none";
      const discountValue = Math.max(0, Number(input.discountValue ?? 0));
      const { discountFcfa, netPriceFcfa } = computeDiscountBreakdown(
        plan.priceAmount,
        discountType,
        discountValue
      );

      const paymentMode = input.paymentMode ?? "full";
      const defaultFirst = getDefaultFirstInstallmentFcfa({
        ...plan,
        priceAmount: netPriceFcfa,
      });
      const paidAmountFcfa =
        paymentMode === "installment" && netPriceFcfa > 0
          ? Math.min(
              netPriceFcfa,
              Math.max(0, input.paidAmountFcfa ?? defaultFirst)
            )
          : netPriceFcfa;
      const remainingAmountFcfa =
        paymentMode === "installment" && netPriceFcfa > 0
          ? Math.max(0, netPriceFcfa - paidAmountFcfa)
          : 0;
      const isSettled = remainingAmountFcfa === 0;
      const defaultDelay = getDefaultInstallmentDelayDays(plan.billingPeriodDays);
      const secondPaymentDueDate =
        !isSettled
          ? input.secondPaymentDueDate?.trim() ||
            addDaysToIso(enrolledAt, defaultDelay)
          : null;
      const nextPaymentType: "completion" | "renewal" =
        !isSettled && secondPaymentDueDate ? "completion" : "renewal";
      const nextPaymentDate =
        nextPaymentType === "completion" && secondPaymentDueDate
          ? secondPaymentDueDate
          : input.renewalDate;

      const sub: Subscription = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: id,
        planId: plan.id,
        planName: plan.name,
        planSlug: plan.slug,
        amountFcfa: paidAmountFcfa,
        paymentMode,
        paidAmountFcfa,
        remainingAmountFcfa,
        secondPaymentDueDate,
        isSettled,
        kind: "enrollment",
        billingDays,
        startDate: enrolledAt,
        renewalDate: input.renewalDate,
        status:
          input.status === "churn"
            ? "cancelled"
            : input.status === "paused"
              ? "paused"
              : "active",
        isCurrent: true,
        discountType,
        discountValue,
        discountFcfa,
        cefrLevel: input.englishLevel,
        createdAt: nowIso,
      };

      const todayStr = getTodayIsoInParis();
      const churnedAt =
        input.status === "churn" ? (input.churnedAt?.trim() || todayStr) : null;
      const pausedAt =
        input.status === "paused" ? (input.pausedAt?.trim() || todayStr) : null;
      const pauseUntil =
        input.status === "paused" && pausedAt
          ? input.pauseUntil?.trim() ||
            addDaysToIso(pausedAt, input.pauseDays ?? 14)
          : null;
      const pauseDays =
        input.status === "paused" && pausedAt && pauseUntil
          ? Math.max(
              1,
              Math.min(
                730,
                differenceInCalendarDays(parseISO(pauseUntil), parseISO(pausedAt))
              )
            )
          : null;
      const frozenDaysLeft =
        input.status === "paused" && pausedAt
          ? Math.max(
              0,
              differenceInCalendarDays(
                parseISO(input.renewalDate),
                parseISO(pausedAt)
              )
            )
          : null;
      const frozenSecondPaymentDaysLeft =
        input.status === "paused" && pausedAt && !isSettled && secondPaymentDueDate
          ? Math.max(
              0,
              differenceInCalendarDays(
                parseISO(secondPaymentDueDate),
                parseISO(pausedAt)
              )
            )
          : null;

      const matchedClass = input.classId
        ? (store.classes.find((c) => c.id === input.classId) ?? null)
        : null;

      const detail: LearnerDetail = {
        id,
        profileId: null,
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        phoneCountryCode: input.phoneCountryCode?.trim() ?? "",
        phoneNumber: input.phoneNumber?.trim() ?? "",
        companyId: matchedCompany?.id ?? null,
        companyName: trimmedCompany,
        countryCode: input.countryCode.toUpperCase(),
        englishLevel: input.englishLevel,
        status: input.status,
        teacherId: teacher?.id ?? null,
        teacherName: teacher?.fullName ?? null,
        classId: matchedClass?.id ?? null,
        className: matchedClass?.name ?? null,
        planId: plan.id,
        planSlug: plan.slug,
        planName: plan.name,
        renewalDate: input.renewalDate,
        nextPaymentDate,
        nextPaymentType,
        daysLeft:
          input.status === "churn"
            ? 0
            : input.status === "paused" && frozenDaysLeft !== null
              ? frozenDaysLeft
              : getDaysLeft(nextPaymentDate),
        pendingCompletionFcfa: remainingAmountFcfa,
        pendingCompletionDueDate: secondPaymentDueDate,
        enrolledAt,
        churnedAt,
        pausedAt,
        pauseDays,
        pauseUntil,
        frozenDaysLeft,
        frozenSecondPaymentDaysLeft,
        pauseDaysLeft:
          input.status === "paused" && pauseUntil
            ? getDaysLeft(pauseUntil)
            : null,
        notes: input.notes ?? "",
        createdAt: nowIso,
        updatedAt: nowIso,
        subscriptions: [sub],
        events: [
          {
            id: `evt-${crypto.randomUUID().slice(0, 8)}`,
            learnerId: id,
            type: "plan_change",
            fromValue: null,
            toValue: plan.name,
            actorName,
            createdAt: nowIso,
          },
        ],
      };

      store.learners.unshift(detail);
      return toOverview(detail);
    },

    async update(
      id: string,
      input: UpdateLearnerInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];

      if (input.email) {
        const normalizedEmail = input.email.trim().toLowerCase();
        const conflict = store.learners.some(
          (l) => l.id !== id && l.email.toLowerCase() === normalizedEmail
        );
        if (conflict) {
          throw new Error("A learner with this email address already exists.");
        }
      }

      const nowIso = new Date().toISOString();
      const events = [...existing.events];

      if (input.status && input.status !== existing.status) {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "status_change",
          fromValue: existing.status,
          toValue: input.status,
          actorName,
          createdAt: nowIso,
        });
      }

      if (input.englishLevel && input.englishLevel !== existing.englishLevel) {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "level_change",
          fromValue: existing.englishLevel,
          toValue: input.englishLevel,
          actorName,
          createdAt: nowIso,
        });
      }

      let nextPlan = store.plans.find((p) => p.id === existing.planId);
      if (input.planId && input.planId !== existing.planId) {
        const foundPlan = store.plans.find((p) => p.id === input.planId);
        if (foundPlan) {
          events.unshift({
            id: `evt-${crypto.randomUUID().slice(0, 8)}`,
            learnerId: id,
            type: "plan_change",
            fromValue: existing.planName,
            toValue: foundPlan.name,
            actorName,
            createdAt: nowIso,
          });
          nextPlan = foundPlan;
        }
      }

      let nextCompanyId = existing.companyId;
      let nextCompanyName = existing.companyName;
      if (input.companyName !== undefined) {
        const trimmedCompany = input.companyName?.trim() || null;
        nextCompanyName = trimmedCompany;
        nextCompanyId = trimmedCompany
          ? (store.companies.find(
              (c) => c.name.toLowerCase() === trimmedCompany.toLowerCase()
            )?.id ?? null)
          : null;
      }

      const teacher =
        input.teacherId !== undefined
          ? (store.teachers.find((t) => t.id === input.teacherId) ?? null)
          : existing.teacherId
            ? (store.teachers.find((t) => t.id === existing.teacherId) ?? null)
            : null;

      const nextStatus = input.status ?? existing.status;
      const todayStr = getTodayIsoInParis();
      if (existing.status === "churn" && nextStatus !== "churn") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "note",
          fromValue: existing.churnedAt ?? todayStr,
          toValue: `Returned from churn (was churned on ${existing.churnedAt ?? todayStr})`,
          actorName,
          createdAt: nowIso,
        });
      }

      const wasPausedNowActive =
        existing.status === "paused" && nextStatus === "active";
      const nextRenewal =
        wasPausedNowActive &&
        (!input.renewalDate || input.renewalDate === existing.renewalDate) &&
        existing.frozenDaysLeft !== undefined &&
        existing.frozenDaysLeft !== null
          ? addDaysToIso(todayStr, existing.frozenDaysLeft)
          : (input.renewalDate ?? existing.renewalDate);
      const nextEnrolledAt = input.enrolledAt?.trim() || existing.enrolledAt;

      let nextChurnedAt = existing.churnedAt ?? null;
      let nextPausedAt = existing.pausedAt ?? null;
      let nextPauseDays = existing.pauseDays ?? null;
      let nextPauseUntil = existing.pauseUntil ?? null;
      let nextFrozenDays = existing.frozenDaysLeft ?? null;
      let nextFrozen2ndDays = existing.frozenSecondPaymentDaysLeft ?? null;

      if (nextStatus === "churn") {
        nextChurnedAt = input.churnedAt?.trim() || existing.churnedAt || todayStr;
        nextPausedAt = null;
        nextPauseDays = null;
        nextPauseUntil = null;
        nextFrozenDays = null;
        nextFrozen2ndDays = null;
      } else if (nextStatus === "paused") {
        nextChurnedAt = null;
        if (
          existing.status !== "paused" ||
          input.pausedAt ||
          input.pauseDays ||
          input.pauseUntil
        ) {
          nextPausedAt = input.pausedAt?.trim() || existing.pausedAt || todayStr;
          if (input.pauseUntil) {
            nextPauseUntil = input.pauseUntil.trim();
            nextPauseDays = Math.max(
              1,
              Math.min(
                730,
                differenceInCalendarDays(
                  parseISO(nextPauseUntil),
                  parseISO(nextPausedAt)
                )
              )
            );
          } else {
            nextPauseDays = Math.max(
              1,
              Math.min(730, input.pauseDays ?? existing.pauseDays ?? 14)
            );
            nextPauseUntil = addDaysToIso(nextPausedAt, nextPauseDays);
          }
          if (existing.status !== "paused") {
            nextFrozenDays = Math.max(
              0,
              differenceInCalendarDays(
                parseISO(nextRenewal),
                parseISO(nextPausedAt)
              )
            );
            const pendingSub = existing.subscriptions.find(
              (s) => !s.isSettled && s.remainingAmountFcfa > 0 && s.secondPaymentDueDate
            );
            nextFrozen2ndDays =
              pendingSub?.secondPaymentDueDate
                ? Math.max(
                    0,
                    differenceInCalendarDays(
                      parseISO(pendingSub.secondPaymentDueDate),
                      parseISO(nextPausedAt)
                    )
                  )
                : null;
          }
        }
      } else {
        nextChurnedAt = null;
        nextPausedAt = null;
        nextPauseDays = null;
        nextPauseUntil = null;
        nextFrozenDays = null;
        nextFrozen2ndDays = null;
      }

      const nextClass =
        input.classId !== undefined
          ? input.classId
            ? (store.classes.find((c) => c.id === input.classId) ?? null)
            : null
          : existing.classId
            ? (store.classes.find((c) => c.id === existing.classId) ?? null)
            : null;

      const updated: LearnerDetail = {
        ...existing,
        fullName: input.fullName?.trim() ?? existing.fullName,
        email: input.email?.trim().toLowerCase() ?? existing.email,
        phoneCountryCode:
          input.phoneCountryCode !== undefined
            ? input.phoneCountryCode.trim()
            : (existing.phoneCountryCode ?? ""),
        phoneNumber:
          input.phoneNumber !== undefined
            ? input.phoneNumber.trim()
            : (existing.phoneNumber ?? ""),
        englishLevel: input.englishLevel ?? existing.englishLevel,
        countryCode: input.countryCode?.toUpperCase() ?? existing.countryCode,
        status: nextStatus,
        planId: nextPlan?.id ?? existing.planId,
        planSlug: nextPlan?.slug ?? existing.planSlug,
        planName: nextPlan?.name ?? existing.planName,
        companyId: nextCompanyId,
        companyName: nextCompanyName,
        teacherId: teacher?.id ?? null,
        teacherName: teacher?.fullName ?? null,
        classId: nextClass?.id ?? null,
        className: nextClass?.name ?? null,
        enrolledAt: nextEnrolledAt,
        renewalDate: nextRenewal,
        churnedAt: nextChurnedAt,
        pausedAt: nextPausedAt,
        pauseDays: nextPauseDays,
        pauseUntil: nextPauseUntil,
        frozenDaysLeft: nextFrozenDays,
        frozenSecondPaymentDaysLeft: nextFrozen2ndDays,
        daysLeft:
          nextStatus === "churn"
            ? 0
            : nextStatus === "paused" && nextFrozenDays !== null
              ? nextFrozenDays
              : getDaysLeft(nextRenewal),
        notes: input.notes ?? existing.notes,
        updatedAt: nowIso,
        events,
      };

      if (updated.subscriptions.length > 0) {
        const firstSub = updated.subscriptions[0];
        const nextSubStart = input.enrolledAt?.trim()
          ? firstSub.kind === "enrollment"
            ? input.enrolledAt.trim()
            : firstSub.startDate
          : firstSub.startDate;
        const planChanged = Boolean(
          nextPlan && input.planId && input.planId !== existing.planId
        );
        const subDiscount = firstSub.discountFcfa ?? 0;
        const discountedTarget =
          nextPlan ? Math.max(0, nextPlan.priceAmount - subDiscount) : 0;
        const nextPaid =
          planChanged && nextPlan
            ? firstSub.isSettled && firstSub.kind !== "completion"
              ? discountedTarget
              : firstSub.isSettled
                ? firstSub.paidAmountFcfa
                : Math.min(firstSub.paidAmountFcfa, discountedTarget)
            : firstSub.paidAmountFcfa;
        const nextRemaining =
          planChanged && nextPlan
            ? firstSub.isSettled
              ? 0
              : Math.max(0, discountedTarget - nextPaid)
            : firstSub.remainingAmountFcfa;
        const nextBillingDays = Math.max(
          1,
          Math.min(
            730,
            differenceInCalendarDays(
              parseISO(updated.renewalDate),
              parseISO(nextSubStart)
            ) || firstSub.billingDays
          )
        );
        const enrollmentSyncIdx =
          firstSub.kind !== "enrollment" &&
          (input.enrolledAt?.trim() || input.renewalDate)
            ? updated.subscriptions.findIndex((s) => s.kind === "enrollment")
            : -1;

        updated.subscriptions = updated.subscriptions.map((sub, sIdx) => {
          if (sIdx === 0) {
            return {
              ...firstSub,
              planId: updated.planId,
              planName: updated.planName,
              planSlug: updated.planSlug,
              amountFcfa: nextPaid,
              paidAmountFcfa: nextPaid,
              remainingAmountFcfa: nextRemaining,
              billingDays: nextBillingDays,
              startDate: nextSubStart,
              renewalDate: updated.renewalDate,
              status:
                updated.status === "churn"
                  ? "cancelled"
                  : updated.status === "paused"
                    ? "paused"
                    : "active",
            };
          }
          if (sIdx === enrollmentSyncIdx) {
            const syncedStart = input.enrolledAt?.trim() || sub.startDate;
            const syncedRenewal =
              firstSub.kind === "completion" && input.renewalDate
                ? input.renewalDate
                : sub.renewalDate;
            return {
              ...sub,
              startDate: syncedStart,
              renewalDate: syncedRenewal,
              billingDays: Math.max(
                1,
                Math.min(
                  730,
                  differenceInCalendarDays(
                    parseISO(syncedRenewal),
                    parseISO(syncedStart)
                  ) || sub.billingDays
                )
              ),
            };
          }
          return sub;
        });
      }

      const refreshedOverview = toOverview(updated);
      updated.nextPaymentDate = refreshedOverview.nextPaymentDate;
      updated.nextPaymentType = refreshedOverview.nextPaymentType;
      updated.daysLeft = refreshedOverview.daysLeft;
      updated.pendingCompletionFcfa = refreshedOverview.pendingCompletionFcfa;
      updated.pendingCompletionDueDate = refreshedOverview.pendingCompletionDueDate;

      store.learners[idx] = updated;
      return refreshedOverview;
    },

    async changeStatus(
      id: string,
      status: LearnerStatus,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      return this.update(id, { status }, actorName);
    },

    async pauseLearner(
      id: string,
      input: PauseLearnerInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];
      const todayStr = getTodayIsoInParis();
      const pausedAt = input.pausedAt?.trim() || todayStr;
      let pauseUntil: string;
      let pauseDays: number;
      if (input.pauseUntil?.trim()) {
        pauseUntil = input.pauseUntil.trim();
        pauseDays = Math.max(
          1,
          Math.min(
            730,
            differenceInCalendarDays(parseISO(pauseUntil), parseISO(pausedAt))
          )
        );
      } else {
        pauseDays = Math.max(1, Math.min(730, input.pauseDays ?? 14));
        pauseUntil = addDaysToIso(pausedAt, pauseDays);
      }

      const frozenDays =
        existing.status === "paused" &&
        existing.frozenDaysLeft !== undefined &&
        existing.frozenDaysLeft !== null
          ? Math.max(0, existing.frozenDaysLeft)
          : Math.max(
              0,
              differenceInCalendarDays(
                parseISO(existing.renewalDate),
                parseISO(pausedAt)
              )
            );
      const pendingSub = existing.subscriptions.find(
        (s) => !s.isSettled && s.remainingAmountFcfa > 0 && s.secondPaymentDueDate
      );
      const frozen2ndDays =
        existing.status === "paused" &&
        existing.frozenSecondPaymentDaysLeft !== undefined &&
        existing.frozenSecondPaymentDaysLeft !== null
          ? Math.max(0, existing.frozenSecondPaymentDaysLeft)
          : pendingSub?.secondPaymentDueDate
            ? Math.max(
                0,
                differenceInCalendarDays(
                  parseISO(pendingSub.secondPaymentDueDate),
                  parseISO(pausedAt)
                )
              )
            : null;

      const nowIso = new Date().toISOString();
      const events = [...existing.events];
      if (existing.status === "churn") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "note",
          fromValue: existing.churnedAt ?? todayStr,
          toValue: `Returned from churn (was churned on ${existing.churnedAt ?? todayStr})`,
          actorName,
          createdAt: nowIso,
        });
      }
      if (existing.status !== "paused") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "status_change",
          fromValue: existing.status,
          toValue: "paused",
          actorName,
          createdAt: nowIso,
        });
      }
      events.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: id,
        type: "note",
        fromValue: null,
        toValue: `Paused for ${pauseDays} days (${pausedAt} to ${pauseUntil}); froze ${frozenDays} subscription days${
          frozen2ndDays !== null ? ` & ${frozen2ndDays} days for 2nd installment` : ""
        }${input.note?.trim() ? ` — ${input.note.trim()}` : ""}`,
        actorName,
        createdAt: nowIso,
      });

      const updated: LearnerDetail = {
        ...existing,
        status: "paused",
        churnedAt: null,
        pausedAt,
        pauseDays,
        pauseUntil,
        frozenDaysLeft: frozenDays,
        frozenSecondPaymentDaysLeft: frozen2ndDays,
        pauseDaysLeft: getDaysLeft(pauseUntil),
        daysLeft: frozenDays,
        updatedAt: nowIso,
        subscriptions: existing.subscriptions.map((sub, sIdx) =>
          sIdx === 0 ? { ...sub, status: "paused" } : sub
        ),
        events,
      };
      store.learners[idx] = updated;
      return toOverview(updated);
    },

    async resumeLearner(
      id: string,
      input: ResumeLearnerInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];
      const todayStr = getTodayIsoInParis();
      const resumeDate = input.resumeDate?.trim() || todayStr;
      const nowIso = new Date().toISOString();
      const events = [...existing.events];

      if (existing.status === "churn") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "note",
          fromValue: existing.churnedAt ?? resumeDate,
          toValue: `Returned from churn (was churned on ${existing.churnedAt ?? resumeDate})${
            input.note?.trim() ? ` — ${input.note.trim()}` : ""
          }`,
          actorName,
          createdAt: nowIso,
        });
      }
      if (existing.status !== "active") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "status_change",
          fromValue: existing.status,
          toValue: "active",
          actorName,
          createdAt: nowIso,
        });
      }

      let nextRenewal = existing.renewalDate;
      let nextSubscriptions = existing.subscriptions.map((sub, sIdx) =>
        sIdx === 0 ? { ...sub, status: "active" as const } : sub
      );

      if (existing.status === "paused") {
        const frozenDays =
          input.frozenDaysOverride ??
          existing.frozenDaysLeft ??
          Math.max(
            0,
            differenceInCalendarDays(
              parseISO(existing.renewalDate),
              parseISO(resumeDate)
            )
          );
        nextRenewal = addDaysToIso(resumeDate, frozenDays);
        const frozen2nd =
          input.frozenSecondPaymentDaysOverride ??
          existing.frozenSecondPaymentDaysLeft ??
          null;

        let shifted2ndDue: string | null = null;
        nextSubscriptions = existing.subscriptions.map((sub, sIdx) => {
          if (sIdx !== 0) return sub;
          const next2nd =
            !sub.isSettled && sub.remainingAmountFcfa > 0
              ? frozen2nd !== null
                ? addDaysToIso(resumeDate, frozen2nd)
                : sub.secondPaymentDueDate
              : sub.secondPaymentDueDate;
          if (!sub.isSettled && sub.remainingAmountFcfa > 0 && next2nd) {
            shifted2ndDue = next2nd;
          }
          const addedPauseDays = Math.max(
            0,
            differenceInCalendarDays(
              parseISO(nextRenewal),
              parseISO(sub.renewalDate)
            )
          );
          return {
            ...sub,
            status: "active",
            renewalDate: nextRenewal,
            secondPaymentDueDate: next2nd,
            cyclePauseDays: (sub.cyclePauseDays ?? 0) + addedPauseDays,
            billingDays: Math.max(
              1,
              Math.min(
                730,
                differenceInCalendarDays(
                  parseISO(nextRenewal),
                  parseISO(sub.startDate)
                ) || sub.billingDays
              )
            ),
          };
        });

        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "note",
          fromValue: existing.renewalDate,
          toValue: `Resumed from pause on ${resumeDate} (+${frozenDays} frozen days; renewal ${nextRenewal})${
            shifted2ndDue ? `; 2nd payment due ${shifted2ndDue}` : ""
          }${input.note?.trim() ? ` — ${input.note.trim()}` : ""}`,
          actorName,
          createdAt: nowIso,
        });
      }

      const updated: LearnerDetail = {
        ...existing,
        status: "active",
        churnedAt: null,
        pausedAt: null,
        pauseDays: null,
        pauseUntil: null,
        frozenDaysLeft: null,
        frozenSecondPaymentDaysLeft: null,
        pauseDaysLeft: null,
        renewalDate: nextRenewal,
        subscriptions: nextSubscriptions,
        events,
        updatedAt: nowIso,
      };
      const refreshed = toOverview(updated);
      updated.nextPaymentDate = refreshed.nextPaymentDate;
      updated.nextPaymentType = refreshed.nextPaymentType;
      updated.daysLeft = refreshed.daysLeft;
      updated.pendingCompletionDueDate = refreshed.pendingCompletionDueDate;
      store.learners[idx] = updated;
      return refreshed;
    },

    async churnLearner(
      id: string,
      input: ChurnLearnerInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];
      const churnDate = input.churnDate?.trim() || getTodayIsoInParis();
      const nowIso = new Date().toISOString();
      const events = [...existing.events];

      if (existing.status !== "churn") {
        events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "status_change",
          fromValue: existing.status,
          toValue: "churn",
          actorName,
          createdAt: nowIso,
        });
      }
      events.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: id,
        type: "note",
        fromValue: null,
        toValue: `Churned on ${churnDate}${input.note?.trim() ? ` — ${input.note.trim()}` : ""}`,
        actorName,
        createdAt: nowIso,
      });

      const updated: LearnerDetail = {
        ...existing,
        status: "churn",
        churnedAt: churnDate,
        pausedAt: null,
        pauseDays: null,
        pauseUntil: null,
        frozenDaysLeft: null,
        frozenSecondPaymentDaysLeft: null,
        pauseDaysLeft: null,
        daysLeft: 0,
        subscriptions: existing.subscriptions.map((sub, sIdx) =>
          sIdx === 0 ? { ...sub, status: "cancelled" } : sub
        ),
        events,
        updatedAt: nowIso,
      };
      store.learners[idx] = updated;
      return toOverview(updated);
    },

    async renewSubscription(
      id: string,
      input: RenewSubscriptionInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];
      const selectedPlan = input.planId
        ? store.plans.find((p) => p.id === input.planId)
        : store.plans.find((p) => p.id === existing.planId);
      const nextPlan = selectedPlan ?? store.plans[0];
      const extendDays = input.days;

      const todayStr = getTodayIsoInParis();
      const paymentDate = input.startDate?.trim() || todayStr;
      const baseDate =
        existing.status === "paused" &&
        existing.frozenDaysLeft !== undefined &&
        existing.frozenDaysLeft !== null &&
        existing.frozenDaysLeft > 0 &&
        (!input.startDate || input.startDate === todayStr)
          ? addDaysToIso(paymentDate, existing.frozenDaysLeft)
          : input.startDate && input.startDate !== todayStr
            ? paymentDate
            : existing.status !== "churn" && existing.renewalDate >= paymentDate
              ? existing.renewalDate
              : paymentDate;
      const nextRenewalDate = formatISO(
        addDays(new Date(`${baseDate}T00:00:00Z`), extendDays),
        { representation: "date" }
      );
      const nowIso = new Date().toISOString();

      const discountType = input.discountType ?? "none";
      const discountValue = Math.max(0, Number(input.discountValue ?? 0));
      const { discountFcfa, netPriceFcfa } = computeDiscountBreakdown(
        nextPlan.priceAmount,
        discountType,
        discountValue
      );

      const paymentMode = input.paymentMode ?? "full";
      const defaultFirst = getDefaultFirstInstallmentFcfa({
        ...nextPlan,
        priceAmount: netPriceFcfa,
      });
      const paidAmountFcfa =
        paymentMode === "installment" && netPriceFcfa > 0
          ? Math.min(
              netPriceFcfa,
              Math.max(0, input.paidAmountFcfa ?? defaultFirst)
            )
          : netPriceFcfa;
      const remainingAmountFcfa =
        paymentMode === "installment" && netPriceFcfa > 0
          ? Math.max(0, netPriceFcfa - paidAmountFcfa)
          : 0;
      const isSettled = remainingAmountFcfa === 0;
      const defaultRenewDelay = getDefaultInstallmentDelayDays(extendDays);
      const secondPaymentDueDate = !isSettled
        ? input.secondPaymentDueDate?.trim() ||
          addDaysToIso(paymentDate, defaultRenewDelay)
        : null;

      const nextLevel = input.englishLevel ?? existing.englishLevel;

      const newSub: Subscription = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: id,
        planId: nextPlan.id,
        planName: nextPlan.name,
        planSlug: nextPlan.slug,
        amountFcfa: paidAmountFcfa,
        paymentMode,
        paidAmountFcfa,
        remainingAmountFcfa,
        secondPaymentDueDate,
        isSettled,
        kind: "renewal",
        billingDays: extendDays,
        startDate: paymentDate,
        renewalDate: nextRenewalDate,
        status: "active",
        discountType,
        discountValue,
        discountFcfa,
        cefrLevel: nextLevel,
        note: input.note?.trim() ?? "",
        createdAt: nowIso,
      };

      const nextEvents = [...existing.events];
      if (existing.status === "churn") {
        nextEvents.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "note",
          fromValue: existing.churnedAt ?? paymentDate,
          toValue: `Returned from churn (was churned on ${existing.churnedAt ?? paymentDate})`,
          actorName,
          createdAt: nowIso,
        });
      }
      if (nextLevel !== existing.englishLevel) {
        nextEvents.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "level_change",
          fromValue: existing.englishLevel,
          toValue: nextLevel,
          actorName,
          createdAt: nowIso,
        });
      }
      if (nextPlan.id !== existing.planId) {
        nextEvents.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: id,
          type: "plan_change",
          fromValue: existing.planName,
          toValue: nextPlan.name,
          actorName,
          createdAt: nowIso,
        });
      }
      nextEvents.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: id,
        type: "renewal",
        fromValue: existing.renewalDate,
        toValue: `${nextRenewalDate} (+${extendDays} days${discountFcfa > 0 ? `, discount -${discountFcfa} FCFA` : ""}${input.note ? ` — ${input.note}` : ""})`,
        actorName,
        createdAt: nowIso,
      });

      const nextPaymentType: "completion" | "renewal" =
        !isSettled && secondPaymentDueDate ? "completion" : "renewal";
      const nextPaymentDate =
        nextPaymentType === "completion" && secondPaymentDueDate
          ? secondPaymentDueDate
          : nextRenewalDate;

      const updatedSubs = existing.subscriptions.map((s) => ({
        ...s,
        isCurrent: false,
      }));

      const updated: LearnerDetail = {
        ...existing,
        status: "active",
        churnedAt: null,
        pausedAt: null,
        pauseDays: null,
        pauseUntil: null,
        frozenDaysLeft: null,
        frozenSecondPaymentDaysLeft: null,
        pauseDaysLeft: null,
        englishLevel: nextLevel,
        planId: nextPlan.id,
        planSlug: nextPlan.slug,
        planName: nextPlan.name,
        renewalDate: nextRenewalDate,
        nextPaymentDate,
        nextPaymentType,
        pendingCompletionFcfa: remainingAmountFcfa,
        pendingCompletionDueDate: secondPaymentDueDate,
        daysLeft: getDaysLeft(nextPaymentDate),
        updatedAt: nowIso,
        subscriptions: [{ ...newSub, isCurrent: true }, ...updatedSubs],
        events: nextEvents,
      };

      const refreshedOverview = toOverview(updated);
      updated.nextPaymentDate = refreshedOverview.nextPaymentDate;
      updated.nextPaymentType = refreshedOverview.nextPaymentType;
      updated.daysLeft = refreshedOverview.daysLeft;
      updated.pendingCompletionFcfa = refreshedOverview.pendingCompletionFcfa;
      updated.pendingCompletionDueDate = refreshedOverview.pendingCompletionDueDate;

      store.learners[idx] = updated;
      return refreshedOverview;
    },

    async recordCompletion(
      learnerId: string,
      paymentDate?: string,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const idx = store.learners.findIndex((l) => l.id === learnerId);
      if (idx === -1) throw new Error("Learner not found.");
      const existing = store.learners[idx];

      const pendingIdx = existing.subscriptions.findIndex(
        (s) => !s.isSettled && s.remainingAmountFcfa > 0
      );
      if (pendingIdx === -1) {
        throw new Error("No pending installment completion found for this learner.");
      }

      const pendingSub = existing.subscriptions[pendingIdx];
      const settledAmount = pendingSub.remainingAmountFcfa;
      const paidOn = paymentDate?.trim() || getTodayIsoInParis();
      const nowIso = new Date().toISOString();

      const updatedSubs = existing.subscriptions.map((sub, i) =>
        i === pendingIdx
          ? {
              ...sub,
              remainingAmountFcfa: 0,
              isSettled: true,
            }
          : sub
      );

      const completionSub: Subscription = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        learnerId,
        planId: pendingSub.planId,
        planName: pendingSub.planName,
        planSlug: pendingSub.planSlug,
        amountFcfa: settledAmount,
        paymentMode: "installment",
        paidAmountFcfa: settledAmount,
        remainingAmountFcfa: 0,
        secondPaymentDueDate: null,
        isSettled: true,
        kind: "completion",
        billingDays: pendingSub.billingDays,
        startDate: paidOn,
        renewalDate: pendingSub.renewalDate,
        status: "active",
        createdAt: nowIso,
      };

      const updated: LearnerDetail = {
        ...existing,
        updatedAt: nowIso,
        subscriptions: [completionSub, ...updatedSubs],
        events: [
          {
            id: `evt-${crypto.randomUUID().slice(0, 8)}`,
            learnerId,
            type: "renewal",
            fromValue: `${settledAmount} FCFA balance due`,
            toValue: `Installment completed on ${paidOn}`,
            actorName,
            createdAt: nowIso,
          },
          ...existing.events,
        ],
      };

      store.learners[idx] = updated;
      return toOverview(updated);
    },

    async updateSubscription(
      subscriptionId: string,
      input: UpdateSubscriptionInput,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const learnerIdx = store.learners.findIndex(
        (l) =>
          l.id === input.learnerId ||
          l.subscriptions.some((s) => s.id === subscriptionId)
      );
      if (learnerIdx === -1) throw new Error("Transaction record not found.");
      const existing = store.learners[learnerIdx];
      const subIdx = existing.subscriptions.findIndex(
        (s) => s.id === subscriptionId
      );
      if (subIdx === -1) throw new Error("Transaction record not found.");

      const sub = existing.subscriptions[subIdx];
      const targetPlan = input.planId
        ? (store.plans.find((p) => p.id === input.planId) ?? null)
        : (store.plans.find((p) => p.id === sub.planId) ?? null);
      if (!targetPlan) throw new Error("Target plan not found.");

      const nextStartDate = input.startDate.slice(0, 10);
      const nextRenewalDate = input.renewalDate.slice(0, 10);
      const diffDays = differenceInCalendarDays(
        parseISO(nextRenewalDate),
        parseISO(nextStartDate)
      );
      const nextBillingDays =
        diffDays > 0 ? Math.min(730, Math.max(1, diffDays)) : sub.billingDays;
      const nextPaid = Math.max(0, Math.round(input.paidAmountFcfa));
      const nowIso = new Date().toISOString();
      const nextCefrLevel =
        input.cefrLevel !== undefined ? input.cefrLevel : sub.cefrLevel;

      let nextSub: Subscription;
      if (sub.kind === "completion") {
        nextSub = {
          ...sub,
          planId: targetPlan.id,
          planName: targetPlan.name,
          planSlug: targetPlan.slug,
          startDate: nextStartDate,
          renewalDate: nextRenewalDate,
          billingDays: nextBillingDays,
          amountFcfa: nextPaid,
          paidAmountFcfa: nextPaid,
          remainingAmountFcfa: 0,
          secondPaymentDueDate: null,
          isSettled: true,
          cefrLevel: nextCefrLevel,
          note: input.note?.trim() ?? sub.note ?? "",
        };
      } else {
        const discountType = input.discountType ?? sub.discountType ?? "none";
        const discountValue = Math.max(
          0,
          Number(input.discountValue ?? sub.discountValue ?? 0)
        );
        const { discountFcfa } = computeDiscountBreakdown(
          targetPlan.priceAmount,
          discountType,
          discountValue
        );
        const nextRemaining = Math.max(
          0,
          Math.round(
            input.remainingAmountFcfa !== undefined
              ? input.remainingAmountFcfa
              : sub.remainingAmountFcfa
          )
        );
        const nextSettled = nextRemaining === 0;
        const nextPaymentMode =
          nextRemaining > 0 || sub.paymentMode === "installment"
            ? "installment"
            : "full";
        const nextDueDate = nextSettled
          ? null
          : input.secondPaymentDueDate !== undefined
            ? input.secondPaymentDueDate?.trim() || null
            : sub.secondPaymentDueDate;

        nextSub = {
          ...sub,
          planId: targetPlan.id,
          planName: targetPlan.name,
          planSlug: targetPlan.slug,
          startDate: nextStartDate,
          renewalDate: nextRenewalDate,
          billingDays: nextBillingDays,
          amountFcfa: nextPaid,
          paidAmountFcfa: nextPaid,
          remainingAmountFcfa: nextRemaining,
          paymentMode: nextPaymentMode,
          secondPaymentDueDate: nextDueDate,
          isSettled: nextSettled,
          discountType,
          discountValue,
          discountFcfa,
          cefrLevel: nextCefrLevel,
          note: input.note?.trim() ?? sub.note ?? "",
        };
      }

      const nextSubscriptions = existing.subscriptions.map((s, i) =>
        i === subIdx ? nextSub : s
      );
      const isCurrentRow = sub.isCurrent ?? subIdx === 0;
      const nextEnrolledAt =
        sub.kind === "enrollment" ? nextStartDate : existing.enrolledAt;
      const nextEnglishLevel =
        isCurrentRow && nextCefrLevel ? nextCefrLevel : existing.englishLevel;

      const updatedEvents = [...existing.events];
      if (nextEnglishLevel !== existing.englishLevel) {
        updatedEvents.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          learnerId: existing.id,
          type: "level_change",
          fromValue: existing.englishLevel,
          toValue: nextEnglishLevel,
          actorName,
          createdAt: nowIso,
        });
      }
      updatedEvents.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        learnerId: existing.id,
        type: "note",
        fromValue: `${sub.paidAmountFcfa} FCFA (${sub.startDate})`,
        toValue: `Edited ${sub.kind} transaction: ${nextPaid} FCFA (${nextStartDate})${
          nextCefrLevel && nextCefrLevel !== sub.cefrLevel
            ? ` · Level ${nextCefrLevel}`
            : ""
        }`,
        actorName,
        createdAt: nowIso,
      });

      const updated: LearnerDetail = {
        ...existing,
        enrolledAt: nextEnrolledAt,
        englishLevel: nextEnglishLevel,
        planId: isCurrentRow ? nextSub.planId : existing.planId,
        planName: isCurrentRow ? nextSub.planName : existing.planName,
        planSlug: isCurrentRow ? nextSub.planSlug : existing.planSlug,
        renewalDate: isCurrentRow ? nextSub.renewalDate : existing.renewalDate,
        updatedAt: nowIso,
        subscriptions: nextSubscriptions,
        events: updatedEvents,
      };

      const refreshedOverview = toOverview(updated);
      updated.nextPaymentDate = refreshedOverview.nextPaymentDate;
      updated.nextPaymentType = refreshedOverview.nextPaymentType;
      updated.daysLeft = refreshedOverview.daysLeft;
      updated.pendingCompletionFcfa = refreshedOverview.pendingCompletionFcfa;
      updated.pendingCompletionDueDate = refreshedOverview.pendingCompletionDueDate;

      store.learners[learnerIdx] = updated;
      return refreshedOverview;
    },

    async remove(id: string): Promise<void> {
      const idx = store.learners.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error("Learner not found.");
      store.learners.splice(idx, 1);
    },

    async exportRows(
      filters: Omit<LearnerFilters, "page" | "size">
    ): Promise<LearnerOverview[]> {
      const filtered = store.learners
        .map(toOverview)
        .filter((item) => {
          if (!matchesBaseFilters(item, filters)) return false;
          if (filters.status && item.status !== filters.status) return false;
          return true;
        });

      return sortLearners(filtered, filters.sortField, filters.sortDir);
    },

    async listPlans(): Promise<Plan[]> {
      return [...store.plans];
    },

    async createPlan(input: CreatePlanInput): Promise<Plan> {
      const trimmedName = input.name.trim();
      const baseSlug =
        trimmedName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") || "plan";
      let slug = baseSlug;
      let counter = 2;
      while (store.plans.some((p) => p.slug === slug)) {
        slug = `${baseSlug}-${counter}`;
        counter += 1;
      }

      const plan: Plan = {
        id: `plan-${crypto.randomUUID().slice(0, 8)}`,
        slug,
        name: trimmedName,
        description: input.description?.trim() ?? "",
        priceAmount: input.priceAmount,
        currency: "XOF",
        billingPeriodDays: input.billingPeriodDays,
        sessionsPerMonth: input.sessionsPerMonth,
        isActive: input.isActive ?? true,
      };

      store.plans.push(plan);
      return plan;
    },

    async updatePlan(id: string, input: UpdatePlanInput): Promise<Plan> {
      const idx = store.plans.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error("Plan not found.");
      const existing = store.plans[idx];

      const updated: Plan = {
        ...existing,
        name: input.name !== undefined ? input.name.trim() : existing.name,
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        priceAmount:
          input.priceAmount !== undefined
            ? input.priceAmount
            : existing.priceAmount,
        billingPeriodDays:
          input.billingPeriodDays !== undefined
            ? input.billingPeriodDays
            : existing.billingPeriodDays,
        sessionsPerMonth:
          input.sessionsPerMonth !== undefined
            ? input.sessionsPerMonth
            : existing.sessionsPerMonth,
        isActive:
          input.isActive !== undefined ? input.isActive : existing.isActive,
      };

      store.plans[idx] = updated;

      if (updated.name !== existing.name) {
        for (const learner of store.learners) {
          if (learner.planId === id) {
            learner.planName = updated.name;
          }
          for (const sub of learner.subscriptions) {
            if (sub.planId === id) {
              sub.planName = updated.name;
            }
          }
        }
      }

      return updated;
    },

    async updatePlanPrice(id: string, priceAmount: number): Promise<Plan> {
      return this.updatePlan(id, { priceAmount });
    },

    async listCompanies(): Promise<Company[]> {
      return [...store.companies];
    },

    async listTeachers(): Promise<Teacher[]> {
      return [...store.teachers];
    },

    async listCountries(): Promise<string[]> {
      const set = new Set(store.learners.map((l) => l.countryCode.toUpperCase()));
      return Array.from(set).sort((a, b) =>
        getCountryName(a).localeCompare(getCountryName(b))
      );
    },
  };
}
