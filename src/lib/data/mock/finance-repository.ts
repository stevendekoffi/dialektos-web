import { format, parseISO } from "date-fns";
import { getDaysLeft, getTodayIsoInParis } from "@/lib/domain/renewal";
import type {
  FinanceSummary,
  FinanceTransaction,
  MonthlyFinancePoint,
  PlanRevenueBreakdown,
  ScheduledRenewalItem,
} from "@/lib/data/types";
import {
  getPreviousPeriodRange,
  type FinanceFilters,
} from "@/lib/validation/finance";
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

function collectAllTransactions(store: MockStore): FinanceTransaction[] {
  const transactions: FinanceTransaction[] = [];
  for (const learner of store.learners) {
    for (const sub of learner.subscriptions) {
      transactions.push({
        id: sub.id,
        learnerId: learner.id,
        learnerName: learner.fullName,
        learnerEmail: learner.email,
        planId: sub.planId,
        planName: sub.planName,
        planSlug: sub.planSlug,
        kind: sub.kind,
        paymentMode: sub.paymentMode,
        amountFcfa: sub.amountFcfa,
        remainingAmountFcfa: sub.remainingAmountFcfa,
        secondPaymentDueDate: sub.secondPaymentDueDate,
        discountType: sub.discountType ?? "none",
        discountValue: sub.discountValue ?? 0,
        discountFcfa: sub.discountFcfa ?? 0,
        cefrLevel: sub.cefrLevel ?? null,
        billingDays: sub.billingDays,
        date: sub.startDate.slice(0, 10),
        renewalDate: sub.renewalDate.slice(0, 10),
        note: sub.note ?? "",
      });
    }
  }
  for (const entry of store.financeOperations) {
    if (entry.payoutStatus === "pending" || entry.flow !== "income") continue;
    transactions.push({
      id: entry.id,
      learnerId: "",
      learnerName: entry.counterparty || entry.category,
      learnerEmail: entry.category,
      planId: "other-income",
      planName: entry.category,
      planSlug: "other-income",
      kind: "other_income",
      amountFcfa: entry.amountFcfa,
      billingDays: 0,
      date: entry.entryDate.slice(0, 10),
      renewalDate: entry.entryDate.slice(0, 10),
      note: entry.note,
      category: entry.category,
      counterparty: entry.counterparty,
      paymentMethod: entry.paymentMethod,
    });
  }
  return transactions;
}

function matchesTypeAndPlan(
  tx: FinanceTransaction,
  filters: Pick<FinanceFilters, "type" | "plan">
): boolean {
  if (filters.type !== "all" && tx.kind !== filters.type) return false;
  if (filters.plan && tx.planSlug !== filters.plan && tx.planId !== filters.plan) {
    return false;
  }
  return true;
}

export interface FinanceRepository {
  getSummary(filters: FinanceFilters): Promise<FinanceSummary>;
  listAvailableMonths(): Promise<string[]>;
}

export function createMockFinanceRepository(
  customStore?: MockStore
): FinanceRepository {
  const store = customStore ?? getSharedMockStore();

  return {
    async listAvailableMonths(): Promise<string[]> {
      const all = collectAllTransactions(store);
      const set = new Set<string>(all.map((tx) => tx.date.slice(0, 7)));
      set.add(getTodayIsoInParis().slice(0, 7));
      for (const learner of store.learners) {
        set.add(learner.renewalDate.slice(0, 7));
        for (const sub of learner.subscriptions) {
          if (sub.secondPaymentDueDate) {
            set.add(sub.secondPaymentDueDate.slice(0, 7));
          }
        }
      }
      for (const entry of store.financeOperations) {
        if (entry.payoutStatus === "pending") continue;
        set.add(entry.entryDate.slice(0, 7));
      }
      return Array.from(set).sort((a, b) => b.localeCompare(a));
    },

    async getSummary(filters: FinanceFilters): Promise<FinanceSummary> {
      const all = collectAllTransactions(store).filter((tx) =>
        matchesTypeAndPlan(tx, filters)
      );

      const inPeriod = all
        .filter((tx) => tx.date >= filters.from && tx.date <= filters.to)
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return a.learnerName.localeCompare(b.learnerName);
        });

      const prevRange = getPreviousPeriodRange(
        filters.from,
        filters.to,
        filters.month && filters.month !== "all" ? filters.month : undefined
      );
      const inPrevPeriod = all.filter(
        (tx) => tx.date >= prevRange.from && tx.date <= prevRange.to
      );

      let totalRevenue = 0;
      let enrollmentRevenue = 0;
      let enrollmentCount = 0;
      let renewalRevenue = 0;
      let renewalCount = 0;
      let completionRevenue = 0;
      let completionCount = 0;
      let otherIncomeRevenue = 0;
      let otherIncomeCount = 0;

      for (const tx of inPeriod) {
        totalRevenue += tx.amountFcfa;
        if (tx.kind === "enrollment") {
          enrollmentRevenue += tx.amountFcfa;
          enrollmentCount += 1;
        } else if (tx.kind === "renewal") {
          renewalRevenue += tx.amountFcfa;
          renewalCount += 1;
        } else if (tx.kind === "completion") {
          completionRevenue += tx.amountFcfa;
          completionCount += 1;
        } else {
          otherIncomeRevenue += tx.amountFcfa;
          otherIncomeCount += 1;
        }
      }

      let expenseTotalFcfa = 0;
      let expenseCount = 0;
      for (const entry of store.financeOperations) {
        if (
          entry.payoutStatus !== "pending" &&
          entry.flow === "expense" &&
          entry.entryDate >= filters.from &&
          entry.entryDate <= filters.to
        ) {
          expenseTotalFcfa += entry.amountFcfa;
          expenseCount += 1;
        }
      }

      const previousPeriodRevenue = inPrevPeriod.reduce(
        (acc, tx) => acc + tx.amountFcfa,
        0
      );

      const revenueChangePct =
        previousPeriodRevenue > 0
          ? Math.round(
              ((totalRevenue - previousPeriodRevenue) / previousPeriodRevenue) *
                1000
            ) / 10
          : null;

      // Scheduled renewals & due completions & expired unpaid within [filters.from, filters.to]
      const planPriceById = new Map(
        store.plans.map((p) => [p.id, p.priceAmount])
      );
      const scheduledRenewals: ScheduledRenewalItem[] = [];
      const dueCompletions: ScheduledRenewalItem[] = [];
      const expiredUnpaid: ScheduledRenewalItem[] = [];

      for (const learner of store.learners) {
        if (learner.status === "churn" || learner.status === "paused") continue;
        if (
          filters.plan &&
          learner.planSlug !== filters.plan &&
          learner.planId !== filters.plan
        ) {
          continue;
        }

        // 1. Scheduled / overdue subscription renewals
        const renewalIso = learner.renewalDate.slice(0, 10);
        if (renewalIso >= filters.from && renewalIso <= filters.to) {
          const daysLeft = getDaysLeft(renewalIso);
          const item: ScheduledRenewalItem = {
            itemType: "renewal",
            learnerId: learner.id,
            learnerName: learner.fullName,
            learnerEmail: learner.email,
            planId: learner.planId,
            planName: learner.planName,
            planSlug: learner.planSlug,
            amountFcfa: planPriceById.get(learner.planId) ?? 0,
            renewalDate: renewalIso,
            daysLeft,
            status: learner.status,
          };

          if (daysLeft < 0) {
            expiredUnpaid.push(item);
          } else {
            scheduledRenewals.push(item);
          }
        }

        // 2. Unsettled 2nd installment completions due in this period
        for (const sub of learner.subscriptions) {
          if (
            !sub.isSettled &&
            sub.remainingAmountFcfa > 0 &&
            sub.secondPaymentDueDate
          ) {
            const dueIso = sub.secondPaymentDueDate.slice(0, 10);
            if (dueIso >= filters.from && dueIso <= filters.to) {
              const dueDaysLeft = getDaysLeft(dueIso);
              const completionItem: ScheduledRenewalItem = {
                itemType: "completion",
                learnerId: learner.id,
                learnerName: learner.fullName,
                learnerEmail: learner.email,
                planId: sub.planId,
                planName: sub.planName,
                planSlug: sub.planSlug,
                amountFcfa: sub.remainingAmountFcfa,
                renewalDate: dueIso,
                daysLeft: dueDaysLeft,
                status: learner.status,
              };

              dueCompletions.push(completionItem);
              if (dueDaysLeft < 0) {
                expiredUnpaid.push(completionItem);
              }
            }
          }
        }
      }

      scheduledRenewals.sort((a, b) => a.daysLeft - b.daysLeft);
      dueCompletions.sort((a, b) => a.daysLeft - b.daysLeft);
      expiredUnpaid.sort((a, b) => a.daysLeft - b.daysLeft);

      const scheduledRenewalsRevenue = scheduledRenewals.reduce(
        (acc, item) => acc + item.amountFcfa,
        0
      );
      const dueCompletionsRevenue = dueCompletions.reduce(
        (acc, item) => acc + item.amountFcfa,
        0
      );

      // Scheduled Renewals and Completions combines upcoming renewals + non-overdue due completions (or all due completions + upcoming renewals)
      const scheduledAndCompletions = [
        ...scheduledRenewals,
        ...dueCompletions.filter((item) => item.daysLeft >= 0),
      ].sort((a, b) => a.daysLeft - b.daysLeft);

      const scheduledAndCompletionsRevenue = scheduledAndCompletions.reduce(
        (acc, item) => acc + item.amountFcfa,
        0
      );

      const expiredUnpaidRevenue = expiredUnpaid.reduce(
        (acc, item) => acc + item.amountFcfa,
        0
      );

      const trendYear = filters.to.slice(0, 4);
      const monthMap = new Map<string, MonthlyFinancePoint>();
      for (let m = 1; m <= 12; m += 1) {
        const ym = `${trendYear}-${String(m).padStart(2, "0")}`;
        monthMap.set(ym, {
          month: ym,
          label: format(parseISO(`${ym}-01`), "MMM"),
          enrollmentRevenue: 0,
          renewalRevenue: 0,
          totalRevenue: 0,
          transactionCount: 0,
        });
      }

      for (const ym of Array.from(monthMap.keys())) {
        const pt = monthMap.get(ym);
        if (pt) pt.otherIncomeRevenue = 0;
      }

      for (const tx of all) {
        const ym = tx.date.slice(0, 7);
        const point = monthMap.get(ym);
        if (!point) continue;
        if (tx.kind === "enrollment") {
          point.enrollmentRevenue += tx.amountFcfa;
        } else if (tx.kind === "other_income") {
          point.otherIncomeRevenue = (point.otherIncomeRevenue ?? 0) + tx.amountFcfa;
        } else {
          point.renewalRevenue += tx.amountFcfa;
        }
        point.totalRevenue += tx.amountFcfa;
        point.transactionCount += 1;
      }

      const planTotals = new Map<string, PlanRevenueBreakdown>();
      for (const plan of store.plans) {
        planTotals.set(plan.id, {
          planId: plan.id,
          planName: plan.name,
          revenue: 0,
          count: 0,
        });
      }
      for (const tx of inPeriod) {
        const key = tx.kind === "other_income" ? "other-income" : tx.planId;
        const label = tx.kind === "other_income" ? "Other Income" : tx.planName;
        const current = planTotals.get(key) ?? {
          planId: key,
          planName: label,
          revenue: 0,
          count: 0,
        };
        current.revenue += tx.amountFcfa;
        current.count += 1;
        planTotals.set(key, current);
      }

      return {
        totalRevenue,
        previousPeriodRevenue,
        revenueChangePct,
        enrollmentRevenue,
        enrollmentCount,
        renewalRevenue,
        renewalCount,
        completionRevenue,
        completionCount,
        otherIncomeRevenue,
        otherIncomeCount,
        expenseTotalFcfa,
        expenseCount,
        netCashflowFcfa: totalRevenue - expenseTotalFcfa,
        dueCompletionsCount: dueCompletions.length,
        dueCompletionsRevenue,
        scheduledRenewals,
        scheduledRenewalsRevenue,
        scheduledAndCompletions,
        scheduledAndCompletionsRevenue,
        expiredUnpaid,
        expiredUnpaidRevenue,
        transactions: inPeriod,
        monthlyTrend: Array.from(monthMap.values()),
        planBreakdown: Array.from(planTotals.values()),
      };
    },
  };
}
