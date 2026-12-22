import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScheduleWorkspace } from "@/components/operations/schedule-workspace";
import { TeacherSearchSelect } from "@/components/operations/teacher-search-select";
import { createMockAttendanceRepository } from "@/lib/data/mock/attendance-repository";
import { createMockClassRepository } from "@/lib/data/mock/class-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import type { SchoolClass } from "@/lib/data/types";
import {
  deriveTimePeriodFromTime,
  formatClassTimeSlot,
  formatTimeAmPm,
  normalizeSessionTimeTo24h,
} from "@/lib/domain/classes";
import { classFormSchema } from "@/lib/validation/classes";

describe("class validation and domain helpers", () => {
  it("accepts a group class without CEFR level and with multi-teacher per-day schedule times", () => {
    const parsed = classFormSchema.safeParse({
      name: "A2C",
      isIndividual: false,
      individualLearnerId: null,
      cefrLevel: null,
      sessionsPerWeek: 2,
      timePeriod: "early_evening",
      sessionTime: "18:30",
      isActive: true,
      schedules: [
        {
          dayOfWeek: 1,
          teacherId: "t-1",
          sessionTime: "18:30",
          timePeriod: "early_evening",
        },
        {
          dayOfWeek: 6,
          teacherId: "t-2",
          sessionTime: "10:00",
          timePeriod: "daytime",
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.cefrLevel).toBeNull();
      expect(parsed.data.schedules).toHaveLength(2);
      expect(parsed.data.schedules[0].sessionTime).toBe("18:30");
      expect(parsed.data.schedules[1].sessionTime).toBe("10:00");
    }
  });

  it("rejects individual class without an individual learner", () => {
    const parsed = classFormSchema.safeParse({
      name: "Individual — VIP",
      isIndividual: true,
      individualLearnerId: null,
      cefrLevel: "B1",
      sessionsPerWeek: 2,
      schedules: [],
    });

    expect(parsed.success).toBe(false);
  });

  it("converts AM/PM and 24h times, auto-derives period, and formats slots in AM/PM", () => {
    expect(normalizeSessionTimeTo24h("6:30 PM")).toBe("18:30");
    expect(normalizeSessionTimeTo24h("9:00 AM")).toBe("09:00");
    expect(normalizeSessionTimeTo24h("12:00 PM")).toBe("12:00");
    expect(normalizeSessionTimeTo24h("12:00 AM")).toBe("00:00");

    expect(formatTimeAmPm("09:30")).toBe("9:30 AM");
    expect(formatTimeAmPm("18:30")).toBe("6:30 PM");

    expect(deriveTimePeriodFromTime("09:30")).toBe("daytime");
    expect(deriveTimePeriodFromTime("14:00")).toBe("afternoon");
    expect(deriveTimePeriodFromTime("18:30")).toBe("early_evening");
    expect(deriveTimePeriodFromTime("20:00")).toBe("late_evening");

    expect(formatClassTimeSlot("daytime", "09:30")).toBe("Daytime · 9:30 AM");
    expect(formatClassTimeSlot("afternoon", "")).toBe("Afternoon");
    expect(formatClassTimeSlot(null, "19:00")).toBe("Early Evening · 7:00 PM");
  });
});

describe("mock class repository and learner/attendance linkage", () => {
  it("supports group classes with multiple teachers, per-day times, and dynamic learner hydration", async () => {
    const store = createSeedStore();
    const classRepo = createMockClassRepository(store);
    const learnerRepo = createMockLearnerRepository(store);
    const attendanceRepo = createMockAttendanceRepository(store);

    const [t1, t2] = store.teachers;
    const plan = store.plans[0];

    const createdClass = await classRepo.create({
      name: "A2C",
      isIndividual: false,
      individualLearnerId: null,
      cefrLevel: "A2",
      sessionsPerWeek: 2,
      isActive: true,
      schedules: [
        { dayOfWeek: 1, teacherId: t1.id, sessionTime: "18:30" },
        { dayOfWeek: 6, teacherId: t2.id, sessionTime: "10:00" },
      ],
    });

    expect(createdClass.name).toBe("A2C");
    expect(createdClass.schedules).toHaveLength(2);
    expect(createdClass.schedules[0].teacherName).toBe(t1.fullName);
    expect(createdClass.schedules[0].sessionTime).toBe("18:30");
    expect(createdClass.schedules[0].timePeriod).toBe("early_evening");
    expect(createdClass.schedules[1].teacherName).toBe(t2.fullName);
    expect(createdClass.schedules[1].sessionTime).toBe("10:00");
    expect(createdClass.schedules[1].timePeriod).toBe("daytime");
    expect(createdClass.enrolledLearners).toEqual([]);

    // Enroll a learner with a different CEFR level (B1) into A2C — allowed & tracked dynamically
    const createdLearner = await learnerRepo.create(
      {
        fullName: "Koffi Serge",
        email: "koffi.serge@example.com",
        phoneCountryCode: "+225",
        phoneNumber: "0700000001",
        englishLevel: "B1",
        planId: plan.id,
        countryCode: "CI",
        status: "active",
        companyName: "Dialektos Corp",
        teacherId: t1.id,
        classId: createdClass.id,
        enrolledAt: "2026-12-22",
        renewalDate: "2027-01-21",
        paymentMode: "full",
        paidAmountFcfa: plan.priceAmount,
        secondPaymentDueDate: "2027-01-21",
        discountType: "none",
        discountValue: 0,
        notes: "",
      },
      "Test Admin"
    );

    expect(createdLearner.classId).toBe(createdClass.id);
    expect(createdLearner.className).toBe("A2C");

    const refreshed = await classRepo.get(createdClass.id);
    expect(refreshed?.enrolledLearners).toHaveLength(1);
    expect(refreshed?.enrolledLearners[0].fullName).toBe("Koffi Serge");
    expect(refreshed?.enrolledLearners[0].englishLevel).toBe("B1");

    // Record attendance tied to classId
    const sheet = await attendanceRepo.create({
      sessionDate: "2026-12-22",
      classId: createdClass.id,
      cefrLevel: "A2",
      classLabel: createdClass.name,
      topic: "Past Continuous",
      teacherId: t1.id,
      entries: [{ learnerId: createdLearner.id, status: "present" }],
    });

    expect(sheet.classId).toBe(createdClass.id);
    expect(sheet.presentCount).toBe(1);
  });

  it("creates an individual 1-on-1 class linked to its learner", async () => {
    const store = createSeedStore();
    const classRepo = createMockClassRepository(store);
    const targetLearner = store.learners[0];
    const teacher = store.teachers[0];

    const soloClass = await classRepo.create({
      name: `Individual — ${targetLearner.fullName}`,
      isIndividual: true,
      individualLearnerId: targetLearner.id,
      cefrLevel: targetLearner.englishLevel,
      sessionsPerWeek: 3,
      isActive: true,
      schedules: [
        { dayOfWeek: 1, teacherId: teacher.id, sessionTime: "15:00" },
        { dayOfWeek: 3, teacherId: teacher.id, sessionTime: "15:00" },
        { dayOfWeek: 5, teacherId: teacher.id, sessionTime: "15:00" },
      ],
    });

    expect(soloClass.isIndividual).toBe(true);
    expect(soloClass.individualLearnerName).toBe(targetLearner.fullName);
    expect(soloClass.enrolledLearners.map((m) => m.id)).toContain(
      targetLearner.id
    );
  });
});

describe("TeacherSearchSelect", () => {
  it("filters teachers via the search bar and emits the selected teacher id", () => {
    let selected: string | null = null;
    const handleChange = (val: string | null) => {
      selected = val;
    };

    render(
      <TeacherSearchSelect
        value={null}
        onValueChange={handleChange}
        teachers={[
          { id: "t-1", fullName: "Koffi Lazare", status: "active" },
          { id: "t-2", fullName: "Gboko Fabrice", status: "active" },
        ]}
        placeholder="Select teacher..."
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Select teacher/i }));
    const searchInput = screen.getByPlaceholderText("Type teacher name...");
    fireEvent.change(searchInput, { target: { value: "fabrice" } });

    expect(screen.queryByRole("option", { name: "Koffi Lazare" })).toBeNull();
    const match = screen.getByRole("option", { name: "Gboko Fabrice" });
    fireEvent.click(match);

    expect(selected).toBe("t-2");
  });
});

describe("ScheduleWorkspace Calendar & Conflict Detection", () => {
  const sampleClasses: SchoolClass[] = [
    {
      id: "c-1",
      name: "A2C",
      isIndividual: false,
      individualLearnerId: null,
      individualLearnerName: null,
      cefrLevel: "A2",
      sessionsPerWeek: 2,
      timePeriod: "early_evening",
      sessionTime: "18:30",
      isActive: true,
      schedules: [
        {
          dayOfWeek: 1,
          teacherId: "t-1",
          teacherName: "Yao Jean Joel",
          timePeriod: "early_evening",
          sessionTime: "18:30",
        },
        {
          dayOfWeek: 6,
          teacherId: "t-2",
          teacherName: "Fofana Vassolémanan",
          timePeriod: "daytime",
          sessionTime: "10:00",
        },
      ],
      enrolledLearners: [],
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    },
    {
      id: "c-2",
      name: "B1A",
      isIndividual: false,
      individualLearnerId: null,
      individualLearnerName: null,
      cefrLevel: "B1",
      sessionsPerWeek: 1,
      timePeriod: "early_evening",
      sessionTime: "18:30",
      isActive: true,
      schedules: [
        {
          dayOfWeek: 1,
          teacherId: "t-1",
          teacherName: "Yao Jean Joel",
          timePeriod: "early_evening",
          sessionTime: "18:30",
        },
      ],
      enrolledLearners: [],
      createdAt: "2026-12-22T00:00:00Z",
      updatedAt: "2026-12-22T00:00:00Z",
    },
  ];

  it("renders AM/PM time rows only, 3-letter weekday headers, detects teacher conflicts, and toggles List view", () => {
    render(
      <ScheduleWorkspace
        classes={sampleClasses}
        options={{
          teachers: [
            { id: "t-1", fullName: "Yao Jean Joel", status: "active" },
            { id: "t-2", fullName: "Fofana Vassolémanan", status: "active" },
          ],
          learners: [],
        }}
      />
    );

    // 3-letter day headers in Calendar view
    expect(screen.getByText("Mon")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();

    // Only hours that have classes, displayed in AM/PM
    expect(screen.getByText("10:00 AM")).toBeInTheDocument();
    expect(screen.getByText("6:30 PM")).toBeInTheDocument();

    // Conflict banner & pills for Yao Jean Joel on Monday 6:30 PM
    expect(
      screen.getByText(/1 teacher scheduling conflict detected/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText("Conflict")).toHaveLength(2);

    // Switch to List view
    fireEvent.click(screen.getByRole("button", { name: /List/i }));
    expect(screen.getByText("Monday")).toBeInTheDocument();
    expect(screen.getByText("Saturday")).toBeInTheDocument();
  });
});
