import { describe, expect, it } from "vitest";
import { createSeedStore } from "@/lib/data/mock/seed";
import { createMockTeacherRepository } from "@/lib/data/mock/teacher-repository";
import { PAYMENT_METHODS } from "@/lib/domain/payment-methods";
import { formatTeacherPhone } from "@/lib/domain/phone-codes";
import {
  parseTeacherFilters,
  teacherFormSchema,
  teacherProfileUpdateSchema,
} from "@/lib/validation/teacher";

describe("teachers domain, validation, and repository", () => {
  it("lists active teachers by default and supports all/churn filtering", async () => {
    const repo = createMockTeacherRepository(createSeedStore());

    const active = await repo.list(parseTeacherFilters({}));
    expect(active.items.every((t) => t.status === "active")).toBe(true);
    expect(active.total).toBe(6);

    const all = await repo.list(parseTeacherFilters({ status: "all" }));
    expect(all.total).toBe(7);

    const churn = await repo.list(parseTeacherFilters({ status: "churn" }));
    expect(churn.total).toBe(1);
    expect(churn.items[0].fullName).toBe("Nadine Koffi");
  });

  it("creates, updates classes & payout methods, toggles churn/active, and removes teacher", async () => {
    const repo = createMockTeacherRepository(createSeedStore());

    const parsed = teacherFormSchema.safeParse({
      fullName: "Kouamé Yao",
      email: "k.yao@dialektos.io",
      phoneCountryCode: "+225",
      phoneNumber: "07 11 22 33 44",
      countryCode: "CI",
      classesTaught: ["A1", "A2", "B1"],
      paymentMethods: [
        { method: "Wave", phoneNumber: "+225 07 11 22 33 44" },
        { method: "Djamo", phoneNumber: "+225 05 99 88 77 66" },
      ],
      status: "active",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const created = await repo.create(parsed.data);
    expect(
      formatTeacherPhone(created.phoneCountryCode, created.phoneNumber)
    ).toBe("+225 07 11 22 33 44");
    expect(created.paymentMethods).toHaveLength(2);

    const profileUpdate = teacherProfileUpdateSchema.safeParse({
      classesTaught: ["B2", "C1"],
      paymentMethods: [
        { method: "Cash", phoneNumber: "+225 07 11 22 33 44" },
        { method: "OM", phoneNumber: "+225 07 00 00 00 00" },
        { method: "MoMo", phoneNumber: "+225 05 11 11 11 11" },
      ],
    });
    expect(profileUpdate.success).toBe(true);
    if (!profileUpdate.success) return;

    const updated = await repo.update(created.id, profileUpdate.data);
    expect(updated.classesTaught).toEqual(["B2", "C1"]);
    expect(updated.paymentMethods).toHaveLength(3);

    const churned = await repo.changeStatus(created.id, "churn");
    expect(churned.status).toBe("churn");

    const reactivated = await repo.changeStatus(created.id, "active");
    expect(reactivated.status).toBe("active");

    await repo.remove(created.id);
    expect(await repo.get(created.id)).toBeNull();
  });

  it("syncs assigned learners dynamically based on teacher classesTaught", async () => {
    const repo = createMockTeacherRepository(createSeedStore());

    // Set teacher-1 to teach only A1
    await repo.update("teacher-1", { classesTaught: ["A1"] });
    const detailA1 = await repo.get("teacher-1");
    expect(detailA1).not.toBeNull();
    expect(detailA1?.assignedLearners.length).toBeGreaterThan(0);
    expect(
      detailA1?.assignedLearners.every((l) => l.englishLevel === "A1")
    ).toBe(true);

    // Add C1 and verify assigned learners update accordingly
    await repo.update("teacher-1", { classesTaught: ["A1", "C1"] });
    const detailA1C1 = await repo.get("teacher-1");
    expect(detailA1C1?.assignedLearners.length).toBeGreaterThan(
      detailA1?.assignedLearners.length ?? 0
    );
    expect(
      detailA1C1?.assignedLearners.every(
        (l) => l.englishLevel === "A1" || l.englishLevel === "C1"
      )
    ).toBe(true);
    expect(
      detailA1C1?.assignedLearners.every((l) => l.status !== "churn")
    ).toBe(true);
  });

  it("includes all 5 requested payment methods", () => {
    expect(PAYMENT_METHODS).toEqual(["Cash", "OM", "MoMo", "Wave", "Djamo"]);
  });
});
