import { describe, expect, it } from "vitest";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import { DEFAULT_LEARNER_FILTERS } from "@/lib/validation/filters";

describe("mock learner repository", () => {
  it("defaults to active learners and separates urgent (0..7d) from expired (<0d)", async () => {
    const repo = createMockLearnerRepository(createSeedStore());
    const activePage1 = await repo.list(DEFAULT_LEARNER_FILTERS);
    const counts = await repo.counts();

    expect(activePage1.total).toBe(counts.active);
    expect(activePage1.items.every((l) => l.status === "active")).toBe(true);
    for (let i = 1; i < activePage1.items.length; i += 1) {
      expect(
        activePage1.items[i - 1].enrolledAt >= activePage1.items[i].enrolledAt
      ).toBe(true);
    }

    const urgentResult = await repo.list({
      ...DEFAULT_LEARNER_FILTERS,
      status: undefined,
      renewal: "urgent",
      size: 50,
    });
    expect(urgentResult.total).toBe(counts.urgent);
    expect(
      urgentResult.items.every((l) => l.daysLeft >= 0 && l.daysLeft <= 7)
    ).toBe(true);

    const expiredResult = await repo.list({
      ...DEFAULT_LEARNER_FILTERS,
      status: undefined,
      renewal: "expired",
      size: 50,
    });
    expect(expiredResult.total).toBe(counts.expired);
    expect(expiredResult.total).toBeGreaterThan(0);
    expect(expiredResult.items.every((l) => l.daysLeft < 0)).toBe(true);
  });

  it("computes global status counts when called with no filters", async () => {
    const repo = createMockLearnerRepository(createSeedStore());
    const counts = await repo.counts();

    expect(counts.all).toBe(40);
    expect(counts.all).toBe(counts.active + counts.paused + counts.churn);
    expect(counts.urgent).toBeGreaterThan(0);
  });

  it("exposes Booster (4 calls), Booster+ (8 calls), and CEP (4 calls) plans in FCFA and allows price edits", async () => {
    const repo = createMockLearnerRepository(createSeedStore());
    const plans = await repo.listPlans();
    expect(
      plans.map((p) => ({
        name: p.name,
        calls: p.sessionsPerMonth,
        currency: p.currency,
      }))
    ).toEqual([
      { name: "Booster", calls: 4, currency: "XOF" },
      { name: "Booster+", calls: 8, currency: "XOF" },
      { name: "CEP", calls: 4, currency: "XOF" },
    ]);

    const updated = await repo.updatePlanPrice("plan-booster", 90000);
    expect(updated.priceAmount).toBe(90000);
  });

  it("supports create with free-text companyName, custom renew, and delete", async () => {
    const repo = createMockLearnerRepository(createSeedStore());

    const created = await repo.create({
      fullName: "Elena Vance",
      email: "elena.vance@example.com",
      englishLevel: "C1",
      planId: "plan-cep",
      countryCode: "GB",
      status: "active",
      companyName: "Sonatel Senegal",
      renewalDate: "2026-12-30",
      notes: "Initial onboarding",
    });

    expect(created.fullName).toBe("Elena Vance");
    expect(created.companyName).toBe("Sonatel Senegal");

    await expect(
      repo.create({
        fullName: "Duplicate",
        email: "ELENA.VANCE@example.com",
        englishLevel: "B1",
        planId: "plan-booster",
        countryCode: "US",
        status: "active",
        renewalDate: "2026-12-30",
      })
    ).rejects.toThrow(/already exists/i);

    const updated = await repo.changeStatus(created.id, "paused");
    expect(updated.status).toBe("paused");

    const renewed = await repo.renewSubscription(created.id, {
      days: 90,
      planId: "plan-booster-plus",
      note: "Quarterly extension",
    });
    expect(renewed.status).toBe("active");
    expect(renewed.planName).toBe("Booster+");
    expect(renewed.daysLeft).toBeGreaterThanOrEqual(89);

    await repo.remove(created.id);
    expect(await repo.get(created.id)).toBeNull();
  });

  it("handles phone numbers, pause freezing (including 2nd installment), resume shifting, and churn isolation/return", async () => {
    const repo = createMockLearnerRepository(createSeedStore());

    const created = await repo.create({
      fullName: "Koffi Mensah",
      email: "koffi.mensah@example.com",
      phoneCountryCode: "+225",
      phoneNumber: "07 88 99 00 11",
      englishLevel: "B1",
      planId: "plan-booster-plus",
      countryCode: "CI",
      status: "active",
      enrolledAt: "2026-12-01",
      renewalDate: "2027-03-01",
      paymentMode: "installment",
      paidAmountFcfa: 110000,
      secondPaymentDueDate: "2026-12-31",
    });

    expect(created.phoneCountryCode).toBe("+225");
    expect(created.phoneNumber).toBe("07 88 99 00 11");

    // Pause on 2026-12-10 for 14 days (return 2026-12-24) -> freezes 81 sub days + 21 installment days
    const paused = await repo.pauseLearner(created.id, {
      pausedAt: "2026-12-10",
      pauseDays: 14,
      note: "Travel",
    });
    expect(paused.status).toBe("paused");
    expect(paused.pauseUntil).toBe("2026-12-24");
    expect(paused.frozenDaysLeft).toBe(81);
    expect(paused.frozenSecondPaymentDaysLeft).toBe(21);
    expect(paused.daysLeft).toBe(81);

    // Paused learners do not show in Expiring/Expired renewal lists
    const expiredWhilePaused = await repo.list({
      ...DEFAULT_LEARNER_FILTERS,
      status: undefined,
      renewal: "expired",
      size: 50,
    });
    expect(expiredWhilePaused.items.some((l) => l.id === created.id)).toBe(false);

    // Resume on 2026-12-28 -> renewal shifts to 2026-12-28 + 81d (2027-03-19) & 2nd installment shifts to +21d (2027-01-18)
    const resumed = await repo.resumeLearner(created.id, {
      resumeDate: "2026-12-28",
    });
    expect(resumed.status).toBe("active");
    expect(resumed.renewalDate).toBe("2027-03-19");
    expect(resumed.pendingCompletionDueDate).toBe("2027-01-18");
    expect(resumed.pauseUntil).toBeNull();

    // Mark as churn on 2026-12-29 -> fixes churnedAt, stops daysLeft, hides from Expiring/Expired
    const churned = await repo.churnLearner(created.id, {
      churnDate: "2026-12-29",
      note: "Stopping program",
    });
    expect(churned.status).toBe("churn");
    expect(churned.churnedAt).toBe("2026-12-29");
    expect(churned.daysLeft).toBe(0);

    // Returning from churn logs explicit event in history
    const returned = await repo.resumeLearner(created.id, {
      resumeDate: "2027-01-05",
      note: "Re-joining cohort",
    });
    expect(returned.status).toBe("active");
    expect(returned.churnedAt).toBeNull();
    const detail = await repo.get(created.id);
    expect(
      detail?.events.some((e) =>
        (e.toValue ?? "").includes("Returned from churn")
      )
    ).toBe(true);
  });

  it("floors frozen subscription credit to 0 when pausing an already-expired learner", async () => {
    const repo = createMockLearnerRepository(createSeedStore());
    const expiredLearner = await repo.create({
      fullName: "Expired Pause Test",
      email: "expired.pause@example.com",
      englishLevel: "A2",
      planId: "plan-booster",
      countryCode: "CI",
      status: "active",
      enrolledAt: "2026-11-01",
      renewalDate: "2026-12-07",
    });

    const paused = await repo.pauseLearner(expiredLearner.id, {
      pausedAt: "2026-12-16",
      pauseDays: 14,
    });
    expect(paused.frozenDaysLeft).toBe(0);
    expect(paused.daysLeft).toBe(0);

    const resumed = await repo.resumeLearner(expiredLearner.id, {
      resumeDate: "2026-12-30",
    });
    expect(resumed.renewalDate).toBe("2026-12-30");
  });
});
