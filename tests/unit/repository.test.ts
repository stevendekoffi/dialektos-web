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
});
