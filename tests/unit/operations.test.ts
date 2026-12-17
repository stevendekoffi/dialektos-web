import { describe, expect, it } from "vitest";
import {
  getRequiredPermissionForStaffPath,
  resolveEffectivePermissions,
} from "@/lib/auth/permissions";
import { createMockOperationsRepository } from "@/lib/data/mock/operations-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import {
  ACTION_TASK_FILTER_LABELS,
  ACTION_TASK_LABELS,
  computeActionTotalScore,
  getCallScaleForLevel,
  getMaxScoreForTask,
} from "@/lib/domain/operations";
import { buildOperationsExcelBuffer } from "@/lib/export/operations-excel";
import {
  actionReportFormSchema,
  parseOperationFilters,
} from "@/lib/validation/operations";

describe("Operations domain & scales", () => {
  it("uses /10 (2.5 per criterion) for A1/A2 calls and /20 (5 per criterion) for B1..C1 calls", () => {
    expect(getCallScaleForLevel("A1")).toEqual({ maxTotal: 10, maxPerCriterion: 2.5 });
    expect(getCallScaleForLevel("A2")).toEqual({ maxTotal: 10, maxPerCriterion: 2.5 });
    expect(getCallScaleForLevel("B1")).toEqual({ maxTotal: 20, maxPerCriterion: 5 });
    expect(getCallScaleForLevel("B1+")).toEqual({ maxTotal: 20, maxPerCriterion: 5 });
    expect(getCallScaleForLevel("B2")).toEqual({ maxTotal: 20, maxPerCriterion: 5 });
    expect(getCallScaleForLevel("C1")).toEqual({ maxTotal: 20, maxPerCriterion: 5 });
    expect(getMaxScoreForTask("unit_test", "A1")).toBe(50);
    expect(getMaxScoreForTask("workout", "B2")).toBeNull();
    expect(ACTION_TASK_LABELS.workout).toBe("Workout");
    expect(ACTION_TASK_FILTER_LABELS).toEqual({
      call: "Calls",
      live_session: "Live Sessions",
      workout: "Workouts",
      weekend_activity: "Week-end Activities",
      unit_test: "Unit Tests",
    });
  });

  it("computes total score correctly for calls and unit tests", () => {
    expect(
      computeActionTotalScore({
        taskType: "call",
        level: "A2",
        grammarScore: 2,
        lexicalScore: 1.5,
        pronunciationScore: 2.5,
        fluencyScore: 1.5,
      })
    ).toEqual({ totalScore: 7.5, maxScore: 10 });

    expect(
      computeActionTotalScore({
        taskType: "call",
        level: "B1",
        grammarScore: 4,
        lexicalScore: 3.5,
        pronunciationScore: 4,
        fluencyScore: 4,
      })
    ).toEqual({ totalScore: 15.5, maxScore: 20 });

    expect(
      computeActionTotalScore({
        taskType: "call",
        callSubtype: "dictation",
        level: "A1",
        dictationScore: 8,
        readingPronunciationScore: 2,
      })
    ).toEqual({ totalScore: 10, maxScore: 10 });

    expect(
      computeActionTotalScore({
        taskType: "call",
        callSubtype: "dictation",
        level: "B1",
        dictationScore: 7,
        readingPronunciationScore: 2.5,
      })
    ).toEqual({ totalScore: 9.5, maxScore: 10 });

    expect(
      computeActionTotalScore({
        taskType: "unit_test",
        level: "B2",
        unitTestScore: 43,
      })
    ).toEqual({ totalScore: 43, maxScore: 50 });
  });
});

describe("Operations filters & Zod validation", () => {
  const refDate = new Date("2026-06-15T10:00:00Z");

  it("defaults to current month and supports year, all years, custom range, teacher, learner, task, subtype, level, sort", () => {
    const def = parseOperationFilters({}, refDate);
    expect(def.month).toBe("2026-06");
    expect(def.year).toBe("2026");
    expect(def.from).toBe("2026-06-01");
    expect(def.to).toBe("2026-06-30");

    const byYear = parseOperationFilters({ year: "2025" }, refDate);
    expect(byYear.year).toBe("2025");
    expect(byYear.month).toBe("all");
    expect(byYear.from).toBe("2025-01-01");
    expect(byYear.to).toBe("2025-12-31");

    const allYears = parseOperationFilters({ year: "all" }, refDate);
    expect(allYears.year).toBe("all");
    expect(allYears.from).toBe("2020-01-01");
    expect(allYears.to).toBe("2099-12-31");

    const custom = parseOperationFilters(
      {
        from: "2025-06-01",
        to: "2025-06-04",
        teacher: "t-1",
        learner: "l-1",
        task: "call",
        subtype: "dictation",
        level: "A1",
        sort: "score.asc",
      },
      refDate
    );
    expect(custom.from).toBe("2025-06-01");
    expect(custom.to).toBe("2025-06-04");
    expect(custom.teacherId).toBe("t-1");
    expect(custom.learnerId).toBe("l-1");
    expect(custom.taskType).toBe("call");
    expect(custom.callSubtype).toBe("dictation");
    expect(custom.level).toBe("A1");
    expect(custom.sortField).toBe("score");
    expect(custom.sortDir).toBe("asc");
  });

  it("enforces A1/A2 max 2.5 per call criterion and allows up to 5 for B1..C1, plus 50 for unit test", () => {
    const invalidA1 = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "call",
      callSubtype: "conversation",
      participantLabel: "Koffi Batich",
      cefrLevel: "A1",
      grammarScore: 3,
      lexicalScore: 1.5,
      pronunciationScore: 1.5,
      fluencyScore: 1.5,
    });
    expect(invalidA1.success).toBe(false);

    const validB1 = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "call",
      callSubtype: "conversation",
      participantLabel: "Yannis Tano",
      cefrLevel: "B1",
      grammarScore: 4,
      lexicalScore: 4,
      pronunciationScore: 3.5,
      fluencyScore: 4,
    });
    expect(validB1.success).toBe(true);

    const validDictationA1 = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "call",
      callSubtype: "dictation",
      participantLabel: "Koffi Batich",
      cefrLevel: "A1",
      dictationScore: 8,
      readingPronunciationScore: 2,
    });
    expect(validDictationA1.success).toBe(true);

    const invalidDictationSum = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "call",
      callSubtype: "dictation",
      participantLabel: "Koffi Batich",
      cefrLevel: "A1",
      dictationScore: 8,
      readingPronunciationScore: 3,
    });
    expect(invalidDictationSum.success).toBe(false);

    const invalidTest = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "unit_test",
      participantLabel: "Sonia Boni",
      cefrLevel: "A2",
      unitTestScore: 52,
    });
    expect(invalidTest.success).toBe(false);

    const optionalGroupLabel = actionReportFormSchema.safeParse({
      actionDate: "2026-06-15",
      taskType: "live_session",
      participantLabel: "",
      cefrLevel: "B1",
    });
    expect(optionalGroupLabel.success).toBe(true);
  });
});

describe("Operations mock repository & decoupling", () => {
  it("allows pairing any teacher with any learner regardless of classesTaught, computes KPIs, filters, updates, and exports", async () => {
    const store = createSeedStore();
    store.teachers.push({
      id: "teacher-a1-only",
      profileId: null,
      fullName: "Lazare K.",
      email: "lazare@dialektos.com",
      phoneCountryCode: "+225",
      phoneNumber: "01020304",
      countryCode: "CI",
      classesTaught: ["A1"],
      paymentMethods: [],
      specialties: [],
      status: "active",
    });
    store.learners.push({
      id: "learner-c1",
      profileId: null,
      fullName: "Yannis Tano",
      email: "yannis@example.com",
      companyId: null,
      companyName: "Orange",
      countryCode: "CI",
      englishLevel: "C1",
      status: "active",
      planId: "plan-booster",
      planSlug: "booster",
      planName: "Booster",
      enrolledAt: "2025-01-01",
      renewalDate: "2025-02-01",
      nextPaymentDate: "2025-02-01",
      nextPaymentType: "renewal",
      pendingCompletionFcfa: 0,
      pendingCompletionDueDate: null,
      daysLeft: 10,
      teacherId: null,
      teacherName: null,
      notes: "",
      subscriptions: [],
      events: [],
      createdAt: "2025-01-01T00:00:00Z",
      updatedAt: "2025-01-01T00:00:00Z",
    });

    const repo = createMockOperationsRepository(store);

    const callCreated = await repo.create({
      actionDate: "2025-06-04",
      taskType: "call",
      callSubtype: "conversation",
      teacherId: "teacher-a1-only",
      learnerId: "learner-c1",
      participantLabel: "Yannis Tano",
      cefrLevel: "C1",
      topicComment: "Body Language Conversation",
      grammarScore: 4,
      lexicalScore: 4.5,
      pronunciationScore: 4,
      fluencyScore: 4.5,
    });
    expect(callCreated.teacherId).toBe("teacher-a1-only");
    expect(callCreated.learnerId).toBe("learner-c1");
    expect(callCreated.totalScore).toBe(17);
    expect(callCreated.maxScore).toBe(20);

    const dictationCreated = await repo.create({
      actionDate: "2026-06-06",
      taskType: "call",
      callSubtype: "dictation",
      teacherId: "teacher-a1-only",
      participantLabel: "Sonia Boni",
      cefrLevel: "A1",
      topicComment: "Dictation: Body Language",
      dictationScore: 8,
      readingPronunciationScore: 2,
    });
    expect(dictationCreated.dictationScore).toBe(8);
    expect(dictationCreated.readingPronunciationScore).toBe(2);
    expect(dictationCreated.totalScore).toBe(10);
    expect(dictationCreated.maxScore).toBe(10);

    await repo.create({
      actionDate: "2025-06-05",
      taskType: "unit_test",
      teacherId: "teacher-a1-only",
      learnerId: "learner-c1",
      participantLabel: "Yannis Tano",
      cefrLevel: "C1",
      topicComment: "Unit 3 Assessment",
      unitTestScore: 42,
    });

    await repo.create({
      actionDate: "2026-06-05",
      taskType: "workout",
      teacherId: "teacher-a1-only",
      learnerId: "learner-c1",
      participantLabel: "Yannis Tano",
      cefrLevel: "C1",
      topicComment: "Correction Reports",
    });

    const year2025Filters = parseOperationFilters({ year: "2025" });
    const list2025 = await repo.list(year2025Filters);
    expect(list2025.total).toBe(2);

    const summary2025 = await repo.getSummary(year2025Filters);
    expect(summary2025.totalActions).toBe(2);
    expect(summary2025.callCount).toBe(1);
    expect(summary2025.unitTestCount).toBe(1);
    expect(summary2025.avgCallPct).toBe(85);
    expect(summary2025.avgUnitTestScore).toBe(42);

    const updated = await repo.update(callCreated.id, {
      topicComment: "=HYPERLINK(\"http://evil.com\")",
      grammarScore: 5,
    });
    expect(updated.totalScore).toBe(18);

    const exported = await repo.exportRows(year2025Filters);
    const buffer = await buildOperationsExcelBuffer(exported);
    expect(buffer.byteLength).toBeGreaterThan(1000);

    await repo.remove(callCreated.id);
    const afterDelete = await repo.list(year2025Filters);
    expect(afterDelete.total).toBe(1);
  });
});

describe("Operations permissions", () => {
  it("resolves operations:read, operations:write, and operations:export cleanly across roles", () => {
    expect(getRequiredPermissionForStaffPath("/operations")).toBe("operations:read");
    expect(getRequiredPermissionForStaffPath("/api/operations/export")).toBe(
      "operations:export"
    );

    const opsDefault = resolveEffectivePermissions("ops", null);
    expect(opsDefault).toContain("operations:read");
    expect(opsDefault).toContain("operations:write");
    expect(opsDefault).not.toContain("operations:export");

    const opsRestricted = resolveEffectivePermissions("ops", ["operations:read"]);
    expect(opsRestricted).toContain("operations:read");
    expect(opsRestricted).not.toContain("operations:write");
    expect(opsRestricted).not.toContain("operations:export");

    const adminPerms = resolveEffectivePermissions("admin", null);
    expect(adminPerms).toContain("operations:export");
  });
});
