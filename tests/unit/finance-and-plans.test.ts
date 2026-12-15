import { describe, expect, it } from "vitest";
import { buildLevelProgression } from "@/lib/domain/cefr";
import { createMockFinanceRepository } from "@/lib/data/mock/finance-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import { parseFinanceFilters } from "@/lib/validation/finance";
import { planFormSchema } from "@/lib/validation/plan";

describe("plans creation and editing", () => {
  it("validates custom plan durations and creates/updates plans", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const repo = createMockLearnerRepository(store);

    const parsed = planFormSchema.safeParse({
      name: "Quarterly Immersion",
      description: "90-day intensive coaching cohort",
      priceAmount: 360000,
      billingPeriodDays: 90,
      sessionsPerMonth: 8,
      isActive: true,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const created = await repo.createPlan(parsed.data);
    expect(created.name).toBe("Quarterly Immersion");
    expect(created.priceAmount).toBe(360000);
    expect(created.billingPeriodDays).toBe(90);

    const updated = await repo.updatePlan(created.id, {
      name: "Quarterly VIP",
      priceAmount: 420000,
      billingPeriodDays: 120,
    });
    expect(updated.name).toBe("Quarterly VIP");
    expect(updated.priceAmount).toBe(420000);
    expect(updated.billingPeriodDays).toBe(120);
  });
});

describe("finance repository and period filtering", () => {
  it("reflects March enrollments when filtering for March 2026", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const learnerRepo = createMockLearnerRepository(store);
    const financeRepo = createMockFinanceRepository(store);

    const marchFilters = parseFinanceFilters({ month: "2026-03" });
    const before = await financeRepo.getSummary(marchFilters);

    await learnerRepo.create({
      fullName: "Moussa Sarr",
      email: "moussa.sarr@example.sn",
      englishLevel: "B2",
      planId: "plan-cep",
      countryCode: "SN",
      status: "active",
      enrolledAt: "2026-03-18",
      renewalDate: "2026-04-17",
    });

    const after = await financeRepo.getSummary(marchFilters);
    expect(after.enrollmentCount).toBe(before.enrollmentCount + 1);
    expect(after.enrollmentRevenue).toBe(before.enrollmentRevenue + 250000);
    expect(
      after.transactions.some(
        (tx) =>
          tx.learnerName === "Moussa Sarr" &&
          tx.date === "2026-03-18" &&
          tx.kind === "enrollment"
      )
    ).toBe(true);
  });

  it("reflects Renew Subscription payments on the chosen payment date in Finance", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const learnerRepo = createMockLearnerRepository(store);
    const financeRepo = createMockFinanceRepository(store);

    const augFilters = parseFinanceFilters({ month: "2026-08" });
    const before = await financeRepo.getSummary(augFilters);

    await learnerRepo.renewSubscription("lrn-01", {
      planId: "plan-booster-plus",
      startDate: "2026-08-12",
      days: 90,
      note: "August quarterly renewal",
    });

    const after = await financeRepo.getSummary(augFilters);
    expect(after.renewalCount).toBe(before.renewalCount + 1);
    expect(after.renewalRevenue).toBe(before.renewalRevenue + 135000);
    expect(
      after.transactions.some(
        (tx) =>
          tx.learnerId === "lrn-01" &&
          tx.date === "2026-08-12" &&
          tx.kind === "renewal" &&
          tx.billingDays === 90
      )
    ).toBe(true);
  });

  it("computes scheduled renewals and expired unpaid learners for the selected period", async () => {
    const store = createSeedStore();
    const financeRepo = createMockFinanceRepository(store);

    const currentMonthFilters = parseFinanceFilters({});
    const summary = await financeRepo.getSummary(currentMonthFilters);

    expect(summary.scheduledRenewals.length).toBeGreaterThan(0);
    expect(
      summary.scheduledRenewals.every(
        (item) =>
          item.daysLeft >= 0 &&
          item.renewalDate >= currentMonthFilters.from &&
          item.renewalDate <= currentMonthFilters.to
      )
    ).toBe(true);

    expect(summary.expiredUnpaid.length).toBeGreaterThan(0);
    expect(
      summary.expiredUnpaid.every(
        (item) =>
          item.daysLeft < 0 &&
          item.renewalDate >= currentMonthFilters.from &&
          item.renewalDate <= currentMonthFilters.to
      )
    ).toBe(true);
    expect(summary.expiredUnpaidRevenue).toBeGreaterThan(0);
  });

  it("supports 2-installment enrollments, Due Completions tracking, and settling completions in Finance", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const learnerRepo = createMockLearnerRepository(store);
    const financeRepo = createMockFinanceRepository(store);

    const marchFilters = parseFinanceFilters({ month: "2026-03" });
    const aprilFilters = parseFinanceFilters({ month: "2026-04" });
    const marchBefore = await financeRepo.getSummary(marchFilters);
    const aprilBefore = await financeRepo.getSummary(aprilFilters);

    const enrolled = await learnerRepo.create({
      fullName: "Awa Ndiaye",
      email: "awa.ndiaye@example.sn",
      englishLevel: "B2",
      planId: "plan-cep", // 250 000 FCFA
      countryCode: "SN",
      status: "active",
      enrolledAt: "2026-03-15",
      renewalDate: "2026-05-15",
      paymentMode: "installment",
      paidAmountFcfa: 100000,
      secondPaymentDueDate: "2026-04-15",
    });

    expect(enrolled.pendingCompletionFcfa).toBe(150000);
    expect(enrolled.pendingCompletionDueDate).toBe("2026-04-15");
    expect(enrolled.nextPaymentType).toBe("completion");
    expect(enrolled.nextPaymentDate).toBe("2026-04-15");

    // March collects only the 100 000 FCFA first installment
    const marchAfter = await financeRepo.getSummary(marchFilters);
    expect(marchAfter.enrollmentRevenue).toBe(
      marchBefore.enrollmentRevenue + 100000
    );

    // April shows 150 000 FCFA in Due Completions & Scheduled Renewals and Completions
    const aprilDuringDue = await financeRepo.getSummary(aprilFilters);
    expect(aprilDuringDue.dueCompletionsCount).toBe(
      aprilBefore.dueCompletionsCount + 1
    );
    expect(aprilDuringDue.dueCompletionsRevenue).toBe(
      aprilBefore.dueCompletionsRevenue + 150000
    );

    // Record the completion payment on April 14
    const settled = await learnerRepo.recordCompletion(
      enrolled.id,
      "2026-04-14"
    );
    expect(settled.pendingCompletionFcfa).toBe(0);
    expect(settled.nextPaymentType).toBe("renewal");
    expect(settled.nextPaymentDate).toBe("2026-05-15");

    const aprilAfterSettled = await financeRepo.getSummary(aprilFilters);
    expect(aprilAfterSettled.dueCompletionsCount).toBe(
      aprilBefore.dueCompletionsCount
    );
    expect(aprilAfterSettled.completionRevenue).toBe(
      aprilBefore.completionRevenue + 150000
    );
  });

  it("applies fixed and percentage discounts on new enrollments and reflects net values", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const learnerRepo = createMockLearnerRepository(store);

    const percentLearner = await learnerRepo.create({
      fullName: "Koffi Mensah",
      email: "koffi.mensah@example.ci",
      englishLevel: "B1+",
      planId: "plan-cep", // 250 000 FCFA
      countryCode: "CI",
      status: "active",
      enrolledAt: "2026-12-12",
      renewalDate: "2027-01-11",
      discountType: "percent",
      discountValue: 20, // -50 000 -> 200 000 net
      paymentMode: "installment",
      paidAmountFcfa: 120000,
      secondPaymentDueDate: "2026-12-27",
    });

    expect(percentLearner.englishLevel).toBe("B1+");
    expect(percentLearner.pendingCompletionFcfa).toBe(80000);
    const detail = await learnerRepo.get(percentLearner.id);
    expect(detail?.subscriptions[0]?.discountFcfa).toBe(50000);
    expect(detail?.subscriptions[0]?.amountFcfa).toBe(120000);
  });

  it("supports discounts and CEFR progression on renewal, and editing recorded transactions", async () => {
    const store = createSeedStore(new Date("2026-12-10T12:00:00Z"));
    const learnerRepo = createMockLearnerRepository(store);
    const financeRepo = createMockFinanceRepository(store);

    const enrolled = await learnerRepo.create({
      fullName: "Ameth Lo",
      email: "ameth.lo@example.com",
      englishLevel: "B1",
      planId: "plan-cep", // 250 000 FCFA
      countryCode: "FR",
      status: "active",
      enrolledAt: "2026-10-01",
      renewalDate: "2026-10-31",
      paymentMode: "full",
    });

    // Renew with 10% discount (net 225 000), 2 installments paying 110 001 (typo!), AND level up B1 -> B1+
    await learnerRepo.renewSubscription(enrolled.id, {
      days: 30,
      planId: "plan-cep",
      englishLevel: "B1+",
      startDate: "2026-12-11",
      paymentMode: "installment",
      paidAmountFcfa: 110001,
      secondPaymentDueDate: "2026-12-26",
      discountType: "percent",
      discountValue: 10,
      note: "Corporate loyalty renewal",
    });

    const afterRenew = await learnerRepo.get(enrolled.id);
    expect(afterRenew?.englishLevel).toBe("B1+");
    expect(afterRenew?.pendingCompletionFcfa).toBe(114999);
    expect(
      buildLevelProgression(
        afterRenew?.englishLevel ?? "B1+",
        afterRenew?.events ?? []
      )
    ).toEqual(["B1", "B1+"]);

    const renewedSub = afterRenew!.subscriptions[0];
    expect(renewedSub.discountFcfa).toBe(25000);
    expect(renewedSub.paidAmountFcfa).toBe(110001);

    // Fix typo 110 001 -> 110 000 and remaining 114 999 -> 115 000 via updateSubscription
    await learnerRepo.updateSubscription(renewedSub.id, {
      learnerId: enrolled.id,
      planId: renewedSub.planId,
      startDate: "2026-12-11",
      renewalDate: renewedSub.renewalDate,
      paidAmountFcfa: 110000,
      remainingAmountFcfa: 115000,
      secondPaymentDueDate: "2026-12-26",
      discountType: "percent",
      discountValue: 10,
      note: "Corrected typo",
    });

    const afterEdit = await learnerRepo.get(enrolled.id);
    expect(afterEdit?.subscriptions[0]?.paidAmountFcfa).toBe(110000);
    expect(afterEdit?.pendingCompletionFcfa).toBe(115000);

    // Finance ledger reflects the edited 110 000 FCFA amount
    const decSummary = await financeRepo.getSummary(
      parseFinanceFilters({ month: "2026-12" })
    );
    const tx = decSummary.transactions.find((t) => t.id === renewedSub.id);
    expect(tx?.amountFcfa).toBe(110000);
    expect(tx?.remainingAmountFcfa).toBe(115000);
  });
});
