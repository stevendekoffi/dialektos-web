import { format, parseISO } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { getDaysLeft, getTodayIsoInParis } from "@/lib/domain/renewal";
import type { FinanceRepository } from "@/lib/data/mock/finance-repository";
import type {
  FinanceSummary,
  FinanceTransaction,
  MonthlyFinancePoint,
  PlanRevenueBreakdown,
  ScheduledRenewalItem,
} from "@/lib/data/types";
import type { LearnerStatus } from "@/lib/domain/status";
import {
  getPreviousPeriodRange,
  type FinanceFilters,
} from "@/lib/validation/finance";

function matchesTypeAndPlan(
  tx: FinanceTransaction,
  filters: Pick<FinanceFilters, "type" | "plan">
): boolean {
  if (filters.type !== "all" && tx.kind !== filters.type) return false;
  if (
    filters.plan &&
    tx.planSlug !== filters.plan &&
    tx.planId !== filters.plan
  ) {
    return false;
  }
  return true;
}

export function createSupabaseFinanceRepository(
  supabase: SupabaseClient<Database>
): FinanceRepository {
  return {
    async listAvailableMonths(): Promise<string[]> {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("start_date, renewal_date, second_payment_due_date");

      if (error) {
        throw new Error(
          `Failed to list available finance months: ${error.message}`
        );
      }

      const months = new Set<string>();
      months.add(getTodayIsoInParis().slice(0, 7));
      for (const row of data ?? []) {
        if (row.start_date) months.add(row.start_date.slice(0, 7));
        if (row.renewal_date) months.add(row.renewal_date.slice(0, 7));
        if (row.second_payment_due_date) {
          months.add(row.second_payment_due_date.slice(0, 7));
        }
      }

      return Array.from(months).sort((a, b) => b.localeCompare(a));
    },

    async getSummary(filters: FinanceFilters): Promise<FinanceSummary> {
      const [plansRes, subsRes, overviewRes] = await Promise.all([
        supabase
          .from("plans")
          .select("*")
          .order("price_fcfa", { ascending: true }),
        supabase
          .from("subscriptions")
          .select(
            `
            id,
            learner_id,
            plan_id,
            kind,
            payment_mode,
            amount_fcfa,
            remaining_amount_fcfa,
            second_payment_due_date,
            is_settled,
            discount_type,
            discount_value,
            discount_fcfa,
            cefr_level,
            billing_days,
            start_date,
            renewal_date,
            note,
            plans(id, name, slug),
            learners!inner(id, full_name, email, status)
          `
          ),
        supabase.from("learners_overview").select("*"),
      ]);

      if (plansRes.error) {
        throw new Error(`Failed to fetch plans: ${plansRes.error.message}`);
      }
      if (subsRes.error) {
        throw new Error(
          `Failed to fetch finance transactions: ${subsRes.error.message}`
        );
      }
      if (overviewRes.error) {
        throw new Error(
          `Failed to fetch learner renewals: ${overviewRes.error.message}`
        );
      }

      const plans = plansRes.data ?? [];
      const planPriceById = new Map(
        plans.map((p) => [p.id, Number(p.price_fcfa)])
      );

      const allTransactions: FinanceTransaction[] = [];
      for (const row of subsRes.data ?? []) {
        const planObj = Array.isArray(row.plans) ? row.plans[0] : row.plans;
        const learnerObj = Array.isArray(row.learners)
          ? row.learners[0]
          : row.learners;

        allTransactions.push({
          id: row.id,
          learnerId: row.learner_id,
          learnerName: learnerObj?.full_name ?? "",
          learnerEmail: learnerObj?.email ?? "",
          planId: row.plan_id,
          planName: planObj?.name ?? "",
          planSlug: planObj?.slug ?? "",
          kind: row.kind,
          paymentMode: row.payment_mode,
          amountFcfa: Number(row.amount_fcfa),
          remainingAmountFcfa: Number(row.remaining_amount_fcfa ?? 0),
          secondPaymentDueDate: row.second_payment_due_date
            ? row.second_payment_due_date.slice(0, 10)
            : null,
          discountType:
            row.discount_type === "fixed" || row.discount_type === "percent"
              ? row.discount_type
              : "none",
          discountValue: Number(row.discount_value ?? 0),
          discountFcfa: Number(row.discount_fcfa ?? 0),
          cefrLevel: (row.cefr_level ?? null) as FinanceTransaction["cefrLevel"],
          billingDays: row.billing_days,
          date: row.start_date.slice(0, 10),
          renewalDate: row.renewal_date.slice(0, 10),
          note: row.note ?? "",
        });
      }

      const matching = allTransactions.filter((tx) =>
        matchesTypeAndPlan(tx, filters)
      );

      const inPeriod = matching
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
      const inPrevPeriod = matching.filter(
        (tx) => tx.date >= prevRange.from && tx.date <= prevRange.to
      );

      let totalRevenue = 0;
      let enrollmentRevenue = 0;
      let enrollmentCount = 0;
      let renewalRevenue = 0;
      let renewalCount = 0;
      let completionRevenue = 0;
      let completionCount = 0;

      for (const tx of inPeriod) {
        totalRevenue += tx.amountFcfa;
        if (tx.kind === "enrollment") {
          enrollmentRevenue += tx.amountFcfa;
          enrollmentCount += 1;
        } else if (tx.kind === "renewal") {
          renewalRevenue += tx.amountFcfa;
          renewalCount += 1;
        } else {
          completionRevenue += tx.amountFcfa;
          completionCount += 1;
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

      const scheduledRenewals: ScheduledRenewalItem[] = [];
      const dueCompletions: ScheduledRenewalItem[] = [];
      const expiredUnpaid: ScheduledRenewalItem[] = [];

      for (const learner of overviewRes.data ?? []) {
        if (!learner.id || learner.status === "churn") continue;
        if (
          filters.plan &&
          learner.plan_slug !== filters.plan &&
          learner.plan_id !== filters.plan
        ) {
          continue;
        }

        const renewalIso = (learner.renewal_date ?? "").slice(0, 10);
        if (renewalIso >= filters.from && renewalIso <= filters.to) {
          const daysLeft = getDaysLeft(renewalIso);
          const item: ScheduledRenewalItem = {
            itemType: "renewal",
            learnerId: learner.id,
            learnerName: learner.full_name ?? "",
            learnerEmail: learner.email ?? "",
            planId: learner.plan_id ?? "",
            planName: learner.plan_name ?? "",
            planSlug: learner.plan_slug ?? "",
            amountFcfa: planPriceById.get(learner.plan_id ?? "") ?? 0,
            renewalDate: renewalIso,
            daysLeft,
            status: (learner.status ?? "active") as LearnerStatus,
          };

          if (daysLeft < 0) {
            expiredUnpaid.push(item);
          } else {
            scheduledRenewals.push(item);
          }
        }
      }

      // Unsettled 2nd installment completions due in this period
      for (const row of subsRes.data ?? []) {
        if (
          row.is_settled ||
          Number(row.remaining_amount_fcfa) <= 0 ||
          !row.second_payment_due_date
        ) {
          continue;
        }

        const learnerObj = Array.isArray(row.learners)
          ? row.learners[0]
          : row.learners;
        if (!learnerObj || learnerObj.status === "churn") continue;

        const planObj = Array.isArray(row.plans) ? row.plans[0] : row.plans;
        if (
          filters.plan &&
          planObj?.slug !== filters.plan &&
          row.plan_id !== filters.plan
        ) {
          continue;
        }

        const dueIso = row.second_payment_due_date.slice(0, 10);
        if (dueIso >= filters.from && dueIso <= filters.to) {
          const dueDaysLeft = getDaysLeft(dueIso);
          const completionItem: ScheduledRenewalItem = {
            itemType: "completion",
            learnerId: row.learner_id,
            learnerName: learnerObj.full_name ?? "",
            learnerEmail: learnerObj.email ?? "",
            planId: row.plan_id,
            planName: planObj?.name ?? "",
            planSlug: planObj?.slug ?? "",
            amountFcfa: Number(row.remaining_amount_fcfa),
            renewalDate: dueIso,
            daysLeft: dueDaysLeft,
            status: learnerObj.status as LearnerStatus,
          };

          dueCompletions.push(completionItem);
          if (dueDaysLeft < 0) {
            expiredUnpaid.push(completionItem);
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

      for (const tx of matching) {
        const ym = tx.date.slice(0, 7);
        const point = monthMap.get(ym);
        if (!point) continue;
        if (tx.kind === "enrollment") {
          point.enrollmentRevenue += tx.amountFcfa;
        } else {
          point.renewalRevenue += tx.amountFcfa;
        }
        point.totalRevenue += tx.amountFcfa;
        point.transactionCount += 1;
      }

      const planTotals = new Map<string, PlanRevenueBreakdown>();
      for (const plan of plans) {
        planTotals.set(plan.id, {
          planId: plan.id,
          planName: plan.name,
          revenue: 0,
          count: 0,
        });
      }
      for (const tx of inPeriod) {
        const current = planTotals.get(tx.planId) ?? {
          planId: tx.planId,
          planName: tx.planName,
          revenue: 0,
          count: 0,
        };
        current.revenue += tx.amountFcfa;
        current.count += 1;
        planTotals.set(tx.planId, current);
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
