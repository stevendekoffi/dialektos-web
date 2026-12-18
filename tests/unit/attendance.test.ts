import { beforeEach, describe, expect, it } from "vitest";
import { createMockAttendanceRepository } from "@/lib/data/mock/attendance-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createMockOperationsRepository } from "@/lib/data/mock/operations-repository";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import {
  attendanceFormSchema,
  parseAttendanceFilters,
} from "@/lib/validation/attendance";
import { parseProgressReportFilters } from "@/lib/validation/progress-report";

describe("Live Sessions Attendance validation, repository & Progress Report integration", () => {
  beforeEach(() => {
    delete (globalThis as { __dialektosMockStore?: unknown }).__dialektosMockStore;
  });

  it("validates attendance sheet inputs and rejects unmarked/empty sheets", () => {
    const emptyEntries = attendanceFormSchema.safeParse({
      sessionDate: "2026-12-18",
      cefrLevel: "A2",
      classLabel: "A2A",
      entries: [],
    });
    expect(emptyEntries.success).toBe(false);

    const valid = attendanceFormSchema.safeParse({
      sessionDate: "2026-12-18",
      cefrLevel: "A2",
      classLabel: "A2A",
      topic: "Modals",
      entries: [
        { learnerId: "l-1", status: "present" },
        { learnerId: "l-2", status: "excused" },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it("parses attendance URL filters cleanly", () => {
    const ref = new Date("2026-12-18T10:00:00Z");
    const def = parseAttendanceFilters({}, ref);
    expect(def.month).toBe("2026-12");
    expect(def.from).toBe("2026-12-01");
    expect(def.to).toBe("2026-12-31");

    const lvl = parseAttendanceFilters(
      { year: "2026", month: "all", level: "A2", q: "A2A" },
      ref
    );
    expect(lvl.from).toBe("2026-01-01");
    expect(lvl.to).toBe("2026-12-31");
    expect(lvl.level).toBe("A2");
    expect(lvl.q).toBe("A2A");
  });

  it("creates, updates, filters, deletes attendance sheets and folds Excused into Absence count on Progress Report", async () => {
    const learnerRepo = createMockLearnerRepository();
    const attRepo = createMockAttendanceRepository();
    const opsRepo = createMockOperationsRepository();
    const plans = await learnerRepo.listPlans();
    const todayIso = getTodayIsoInParis();

    const l1 = await learnerRepo.create({
      fullName: "Mariam Konate",
      email: "mariam@example.com",
      englishLevel: "A2",
      planId: plans[0].id,
      countryCode: "CI",
      status: "active",
      enrolledAt: todayIso,
      renewalDate: "2027-01-17",
    });
    const l2 = await learnerRepo.create({
      fullName: "Paul Bamba",
      email: "paul@example.com",
      englishLevel: "A2",
      planId: plans[0].id,
      countryCode: "CI",
      status: "active",
      enrolledAt: todayIso,
      renewalDate: "2027-01-17",
    });

    const s1 = await attRepo.create({
      sessionDate: todayIso,
      cefrLevel: "A2",
      classLabel: "A2A",
      topic: "Listening practice",
      entries: [
        { learnerId: l1.id, status: "present" },
        { learnerId: l2.id, status: "absent" },
      ],
    });
    const s2 = await attRepo.create({
      sessionDate: todayIso,
      cefrLevel: "A2",
      classLabel: "A2A",
      topic: "Past simple",
      entries: [
        { learnerId: l1.id, status: "excused" }, // Counts as absence in Progress Report
        { learnerId: l2.id, status: "present" },
      ],
    });
    const s3 = await attRepo.create({
      sessionDate: todayIso,
      cefrLevel: "A2",
      classLabel: "A2A",
      topic: "Roleplay",
      entries: [
        { learnerId: l1.id, status: "absent" },
        { learnerId: l2.id, status: "present" },
      ],
    });

    expect(s1.presentCount).toBe(1);
    expect(s1.absentCount).toBe(1);
    expect(s2.excusedCount).toBe(1);

    const list = await attRepo.list(
      parseAttendanceFilters({ month: todayIso.slice(0, 7), q: "Mariam" })
    );
    expect(list.total).toBe(3);
    expect(list.totalPresentMarks).toBe(3);

    // Check Progress Report for Mariam: 1 present, 1 excused + 1 absent = 2 absences out of 3
    const report = await opsRepo.getLearnerProgressReport(
      l1.id,
      parseProgressReportFilters({ preset: "30d" })
    );
    expect(report).not.toBeNull();
    expect(report?.liveSessionsAttendance).toEqual({
      totalSessions: 3,
      attendedCount: 1,
      absentCount: 2,
    });

    // Update s2 so Mariam was Present -> now 2 attended, 1 absent
    await attRepo.update(s2.id, {
      sessionDate: todayIso,
      cefrLevel: "A2",
      classLabel: "A2A",
      topic: "Past simple",
      entries: [
        { learnerId: l1.id, status: "present" },
        { learnerId: l2.id, status: "present" },
      ],
    });
    const updatedReport = await opsRepo.getLearnerProgressReport(
      l1.id,
      parseProgressReportFilters({ preset: "30d" })
    );
    expect(updatedReport?.liveSessionsAttendance).toEqual({
      totalSessions: 3,
      attendedCount: 2,
      absentCount: 1,
    });

    await attRepo.remove(s3.id);
    const afterRemove = await attRepo.list(
      parseAttendanceFilters({ month: todayIso.slice(0, 7) })
    );
    expect(afterRemove.total).toBe(2);
  });
});
