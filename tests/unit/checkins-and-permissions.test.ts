import { describe, expect, it } from "vitest";
import {
  canViewLearnerFinancials,
  canViewLearnerProfile,
  isStaffPathAllowed,
} from "@/lib/auth/permissions";
import { createMockCheckinRepository } from "@/lib/data/mock/checkin-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import type { Subscription } from "@/lib/data/types";
import { computeLearnerCheckinMilestones } from "@/lib/domain/checkins";

describe("learners:profile granular access", () => {
  it("allows individual /learners/[id] while keeping /learners directory and financials restricted", () => {
    const opsPerms = ["operations:read", "operations:write", "learners:profile"] as const;

    expect(isStaffPathAllowed("ops", opsPerms, "/learners")).toBe(false);
    expect(isStaffPathAllowed("ops", opsPerms, "/learners/lrn-01")).toBe(true);
    expect(isStaffPathAllowed("ops", opsPerms, "/learners/lrn-01/report")).toBe(
      false
    );
    expect(isStaffPathAllowed("ops", opsPerms, "/operations/check-ins")).toBe(
      true
    );
    expect(canViewLearnerProfile([...opsPerms])).toBe(true);
    expect(canViewLearnerFinancials([...opsPerms])).toBe(false);

    // Without learners:profile or learners:read, even individual profile stays blocked
    expect(
      isStaffPathAllowed("ops", ["operations:read"], "/learners/lrn-01")
    ).toBe(false);
  });
});

describe("30 / 60 / 90-day check-ins logic", () => {
  it("calculates 30/60/90 milestones from latest enrollment/renewal, ignores completion row startDate, and keeps overdue items visible until marked", () => {
    const enrollment: Subscription = {
      id: "sub-enroll",
      learnerId: "lrn-1",
      planId: "plan-1",
      planName: "Booster+",
      planSlug: "booster-plus",
      amountFcfa: 110000,
      paymentMode: "installment",
      paidAmountFcfa: 110000,
      remainingAmountFcfa: 0,
      secondPaymentDueDate: null,
      isSettled: true,
      kind: "enrollment",
      billingDays: 90,
      cyclePauseDays: 0,
      startDate: "2026-11-01",
      renewalDate: "2027-01-30",
      status: "active",
      isCurrent: false,
      createdAt: "2026-11-01T09:00:00Z",
    };

    // 2nd installment settlement creates a completion row marked isCurrent = true
    const completion: Subscription = {
      ...enrollment,
      id: "sub-comp",
      kind: "completion",
      startDate: "2026-12-01",
      isCurrent: true,
      createdAt: "2026-12-01T09:00:00Z",
    };

    const { milestones, nextDueMilestone } = computeLearnerCheckinMilestones({
      subscriptions: [completion, enrollment],
      completedCheckins: [],
      todayIso: "2026-12-10", // 9 days past Nov 01 + 30 = Dec 01 -> overdue!
    });

    expect(milestones.map((m) => m.milestoneDay)).toEqual([30, 60, 90]);
    expect(milestones[0].dueDate).toBe("2026-12-01");
    expect(milestones[0].urgency).toBe("overdue");
    expect(nextDueMilestone?.milestoneDay).toBe(30);

    // Once 30d is marked complete, next due becomes 60d (Dec 31 -> 21 days away = upcoming; Dec 28 = approaching 3 days before)
    const after30 = computeLearnerCheckinMilestones({
      subscriptions: [completion, enrollment],
      completedCheckins: [
        {
          id: "chk-1",
          learnerId: "lrn-1",
          subscriptionId: "sub-enroll",
          milestoneDay: 30,
          dueDate: "2026-12-01",
          checkedInDate: "2026-12-10",
          note: "Great speaking flow",
          actorName: "Hannah",
          createdAt: "2026-12-10T10:00:00Z",
        },
      ],
      todayIso: "2026-12-28", // 3 days before Dec 31!
    });

    expect(after30.milestones[0].urgency).toBe("completed");
    expect(after30.nextDueMilestone?.milestoneDay).toBe(60);
    expect(after30.nextDueMilestone?.dueDate).toBe("2026-12-31");
    expect(after30.nextDueMilestone?.urgency).toBe("approaching");
  });

  it("shifts check-in milestones forward by accumulated pause days upon resume and resets on renewal", async () => {
    const store = createSeedStore();
    const learnerRepo = createMockLearnerRepository(store);
    const checkinRepo = createMockCheckinRepository(store);
    const plan = store.plans[0];

    const created = await learnerRepo.create(
      {
        fullName: "Ndiaye Aminata",
        email: "aminata@example.com",
        phoneCountryCode: "+221",
        phoneNumber: "770000000",
        englishLevel: "B1",
        planId: plan.id,
        countryCode: "SN",
        status: "active",
        companyName: "",
        teacherId: store.teachers[0].id,
        enrolledAt: "2026-11-25",
        renewalDate: "2027-02-23", // 90 days
        paymentMode: "full",
        paidAmountFcfa: plan.priceAmount,
        secondPaymentDueDate: "2026-12-25",
        discountType: "none",
        discountValue: 0,
        notes: "",
      },
      "Admin"
    );

    // Pause Dec 05 for 14 days (returns Dec 19), adding +14d to renewal
    await learnerRepo.pauseLearner(
      created.id,
      { pausedAt: "2026-12-05", pauseDays: 14, note: "Travel" },
      "Admin"
    );
    await learnerRepo.resumeLearner(
      created.id,
      { resumeDate: "2026-12-19", note: "Back" },
      "Admin"
    );

    const detail = await learnerRepo.get(created.id);
    expect(detail?.subscriptions[0].cyclePauseDays).toBe(14);

    // 30d milestone shifts from Dec 25 -> Jan 08 (+14 days)
    const shifted = computeLearnerCheckinMilestones({
      subscriptions: detail!.subscriptions,
      completedCheckins: [],
      todayIso: "2026-12-25",
    });
    expect(shifted.milestones[0].dueDate).toBe("2027-01-08");

    // Check board integration + mark + undo
    const targetDate = shifted.milestones[0].dueDate;
    const subId = detail!.subscriptions[0].id;
    const saved = await checkinRepo.markCheckedIn(
      {
        learnerId: created.id,
        subscriptionId: subId,
        milestoneDay: 30,
        dueDate: targetDate,
        checkedInDate: "2026-12-25",
        note: "On track",
      },
      "Ops Lead"
    );
    expect(saved.milestoneDay).toBe(30);

    const boardAfterMark = await checkinRepo.getBoardData();
    expect(boardAfterMark.completedItems.some((c) => c.id === saved.id)).toBe(
      true
    );

    await checkinRepo.undoCheckin(saved.id);
    const listAfterUndo = await checkinRepo.listByLearner(created.id);
    expect(listAfterUndo).toHaveLength(0);

    // Renewing starts a fresh 30/60/90 cycle with cyclePauseDays = 0
    await learnerRepo.renewSubscription(
      created.id,
      {
        planId: plan.id,
        startDate: "2027-02-23",
        days: 90,
        paymentMode: "full",
        paidAmountFcfa: plan.priceAmount,
      },
      "Admin"
    );
    const renewedDetail = await learnerRepo.get(created.id);
    const renewedCheckins = computeLearnerCheckinMilestones({
      subscriptions: renewedDetail!.subscriptions,
      completedCheckins: [saved],
      todayIso: "2027-03-23",
    });
    expect(renewedCheckins.cycleSubscription?.startDate).toBe("2027-02-23");
    expect(renewedCheckins.cycleSubscription?.cyclePauseDays ?? 0).toBe(0);
    expect(renewedCheckins.milestones[0].dueDate).toBe("2027-03-25");
    expect(renewedCheckins.nextDueMilestone?.milestoneDay).toBe(30);
    expect(renewedCheckins.nextDueMilestone?.urgency).toBe("approaching");
  });
});
