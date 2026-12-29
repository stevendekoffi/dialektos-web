import { describe, expect, it } from "vitest";
import { createMockAttendanceRepository } from "@/lib/data/mock/attendance-repository";
import { createMockFinanceOperationsRepository } from "@/lib/data/mock/finance-operations-repository";
import { createMockFinanceRepository } from "@/lib/data/mock/finance-repository";
import { createMockOperationsRepository } from "@/lib/data/mock/operations-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import { createMockTeacherPayrollRepository } from "@/lib/data/mock/teacher-payroll-repository";
import {
  DEFAULT_CHECKED_PAYROLL_TASKS,
  PAYROLL_TASK_ORDER,
  TEACHER_PAYOUT_CATEGORY,
  computePayoutTransactionFees,
} from "@/lib/domain/finance-ops";
import {
  financeOperationFormSchema,
  parseFinanceOperationsTab,
  recordTeacherPayoutSchema,
} from "@/lib/validation/finance";

describe("Teacher Payroll domain & repository", () => {
  it("defaults checked tasks to live_session and call", () => {
    expect(DEFAULT_CHECKED_PAYROLL_TASKS).toEqual(["live_session", "call"]);
    expect(PAYROLL_TASK_ORDER).toEqual([
      "live_session",
      "call",
      "workout",
      "weekend_activity",
      "unit_test",
    ]);
  });

  it("computes transaction fees by subtraction and parses tab params", () => {
    expect(computePayoutTransactionFees(103000, 104500)).toBe(1500);
    expect(computePayoutTransactionFees(103000, 103000)).toBe(0);
    expect(computePayoutTransactionFees(103000, 100000)).toBe(0);
    expect(computePayoutTransactionFees(null, 50000)).toBe(0);

    expect(parseFinanceOperationsTab({})).toBe("ledger");
    expect(parseFinanceOperationsTab({ tab: "payroll" })).toBe("payroll");
  });

  it("rejects totalPaidOutFcfa smaller than basePayoutFcfa in validation", () => {
    const payoutResult = recordTeacherPayoutSchema.safeParse({
      teacherId: "teacher-1",
      teacherName: "Sarah Jenkins",
      payoutPeriod: "2026-12",
      entryDate: "2026-12-28",
      basePayoutFcfa: 103000,
      totalPaidOutFcfa: 99000,
      paymentMethod: "Wave",
    });
    expect(payoutResult.success).toBe(false);

    const editResult = financeOperationFormSchema.safeParse({
      flow: "expense",
      category: TEACHER_PAYOUT_CATEGORY,
      amountFcfa: 99000,
      entryDate: "2026-12-28",
      basePayoutFcfa: 103000,
    });
    expect(editResult.success).toBe(false);
  });

  it("counts actions from actionReports only, memorizes per-teacher rates, and logs payouts with auto fees", async () => {
    const store = createSeedStore(new Date("2026-12-20T10:00:00Z"));
    const teacher1 = store.teachers[0]!;
    const teacher2 = store.teachers[1]!;

    const opsRepo = createMockOperationsRepository(store);
    const attendanceRepo = createMockAttendanceRepository(store);
    const finOpsRepo = createMockFinanceOperationsRepository(store);
    const payrollRepo = createMockTeacherPayrollRepository(store);

    // Log 2 live_sessions, 1 call, and 1 workout for teacher1 in Dec 2026
    await opsRepo.create({
      actionDate: "2026-12-04",
      taskType: "live_session",
      teacherId: teacher1.id,
      learnerId: store.learners[0]!.id,
      participantLabel: store.learners[0]!.fullName,
      cefrLevel: "B1",
      topicComment: "Modal verbs",
    });
    await opsRepo.create({
      actionDate: "2026-12-11",
      taskType: "live_session",
      teacherId: teacher1.id,
      learnerId: store.learners[1]!.id,
      participantLabel: store.learners[1]!.fullName,
      cefrLevel: "B2",
      topicComment: "Negotiation roleplay",
    });
    await opsRepo.create({
      actionDate: "2026-12-12",
      taskType: "call",
      callSubtype: "conversation",
      teacherId: teacher1.id,
      learnerId: store.learners[0]!.id,
      participantLabel: store.learners[0]!.fullName,
      cefrLevel: "B1",
      grammarScore: 4,
      lexicalScore: 4,
      pronunciationScore: 4,
      fluencyScore: 4,
      topicComment: "Daily standup",
    });
    await opsRepo.create({
      actionDate: "2026-12-15",
      taskType: "workout",
      teacherId: teacher1.id,
      learnerId: store.learners[0]!.id,
      participantLabel: store.learners[0]!.fullName,
      cefrLevel: "B1",
      topicComment: "Irregular verbs",
    });

    // Log an attendance session for teacher1 — must NOT count in payroll (action_reports only)
    await attendanceRepo.create({
      sessionDate: "2026-12-18",
      teacherId: teacher1.id,
      classLabel: "B1A",
      cefrLevel: "B1",
      topic: "Extra live attendance only",
      entries: [{ learnerId: store.learners[0]!.id, status: "present" }],
    });

    // Save distinct rates for teacher1 vs teacher2
    await payrollRepo.saveTeacherRates({
      teacherId: teacher1.id,
      rates: [
        { taskType: "live_session", rateFcfa: 40000 },
        { taskType: "call", rateFcfa: 23000 },
        { taskType: "workout", rateFcfa: 5000 },
      ],
    });
    await payrollRepo.saveTeacherRates({
      teacherId: teacher2.id,
      rates: [{ taskType: "live_session", rateFcfa: 25000 }],
    });

    const data1 = await payrollRepo.getTeacherPayrollData({
      teacherId: teacher1.id,
      from: "2026-12-01",
      to: "2026-12-31",
    });
    const data2 = await payrollRepo.getTeacherPayrollData({
      teacherId: teacher2.id,
      from: "2026-12-01",
      to: "2026-12-31",
    });

    expect(data1.actionCounts.live_session).toBe(2);
    expect(data1.actionCounts.call).toBe(1);
    expect(data1.actionCounts.workout).toBe(1);
    expect(data1.rates.live_session).toBe(40000);
    expect(data1.rates.call).toBe(23000);
    expect(data2.rates.live_session).toBe(25000);
    expect(data2.actionCounts.live_session).toBe(0);

    // Base payout = 2 * 40000 + 1 * 23000 = 103000
    const basePayout =
      data1.actionCounts.live_session * data1.rates.live_session +
      data1.actionCounts.call * data1.rates.call;
    expect(basePayout).toBe(103000);

    // Record payout with 1500 FCFA transfer fees
    const payout = await payrollRepo.recordTeacherPayout(
      {
        teacherId: teacher1.id,
        teacherName: teacher1.fullName,
        payoutPeriod: "2026-12",
        entryDate: "2026-12-28",
        basePayoutFcfa: basePayout,
        totalPaidOutFcfa: 104500,
        paymentMethod: "Wave",
        note: "Payroll Dec 2026",
        rates: [
          { taskType: "live_session", rateFcfa: 40000 },
          { taskType: "call", rateFcfa: 23000 },
        ],
      },
      "Admin"
    );

    expect(payout.flow).toBe("expense");
    expect(payout.category).toBe(TEACHER_PAYOUT_CATEGORY);
    expect(payout.amountFcfa).toBe(104500);
    expect(payout.basePayoutFcfa).toBe(103000);
    expect(payout.transactionFeesFcfa).toBe(1500);

    // Appears in Finance Operations expense ledger
    const finList = await finOpsRepo.list({
      year: "2026",
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      q: "",
      sortField: "entry_date",
      sortDir: "desc",
      page: 1,
      size: 10,
    });
    expect(finList.expenseTotalFcfa).toBe(104500);
    expect(finList.items[0]?.id).toBe(payout.id);

    // Editing Total paid out later recomputes Transaction fees automatically
    const updated = await finOpsRepo.update(payout.id, {
      amountFcfa: 106000,
    });
    expect(updated.amountFcfa).toBe(106000);
    expect(updated.basePayoutFcfa).toBe(103000);
    expect(updated.transactionFeesFcfa).toBe(3000);
  });

  it("excludes pending payouts from Finance Operations ledger & Dashboard until marked Paid", async () => {
    const store = createSeedStore(new Date("2026-12-20T10:00:00Z"));
    const teacher1 = store.teachers[0]!;
    const finOpsRepo = createMockFinanceOperationsRepository(store);
    const financeRepo = createMockFinanceRepository(store);
    const payrollRepo = createMockTeacherPayrollRepository(store);

    const pending = await payrollRepo.recordTeacherPayout(
      {
        teacherId: teacher1.id,
        teacherName: teacher1.fullName,
        payoutPeriod: "2026-12",
        entryDate: "2026-12-28",
        basePayoutFcfa: 50000,
        totalPaidOutFcfa: 50000,
        payoutStatus: "pending",
        paymentMethod: "OM",
        note: "Queued December pay",
      },
      "Admin"
    );

    expect(pending.payoutStatus).toBe("pending");

    const payrollBefore = await payrollRepo.getTeacherPayrollData({
      teacherId: teacher1.id,
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(payrollBefore.pendingPayouts).toHaveLength(1);
    expect(payrollBefore.teacherPayouts).toHaveLength(0);

    const finListBefore = await finOpsRepo.list({
      year: "2026",
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      q: "",
      sortField: "entry_date",
      sortDir: "desc",
      page: 1,
      size: 10,
    });
    expect(finListBefore.expenseTotalFcfa).toBe(0);
    expect(finListBefore.items).toHaveLength(0);

    const dashboardBefore = await financeRepo.getSummary({
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      type: "all",
    });
    expect(dashboardBefore.expenseTotalFcfa).toBe(0);

    // Mark Pending -> Paid with 1200 FCFA transfer fee
    const paid = await payrollRepo.markTeacherPayoutPaid({
      id: pending.id,
      basePayoutFcfa: 50000,
      totalPaidOutFcfa: 51200,
      entryDate: "2026-12-29",
      paymentMethod: "OM",
      note: "Paid via OM",
    });
    expect(paid.payoutStatus).toBe("paid");
    expect(paid.amountFcfa).toBe(51200);
    expect(paid.transactionFeesFcfa).toBe(1200);

    const payrollAfter = await payrollRepo.getTeacherPayrollData({
      teacherId: teacher1.id,
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(payrollAfter.pendingPayouts).toHaveLength(0);
    expect(payrollAfter.teacherPayouts).toHaveLength(1);

    const finListAfter = await finOpsRepo.list({
      year: "2026",
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      q: "",
      sortField: "entry_date",
      sortDir: "desc",
      page: 1,
      size: 10,
    });
    expect(finListAfter.expenseTotalFcfa).toBe(51200);

    const dashboardAfter = await financeRepo.getSummary({
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      type: "all",
    });
    expect(dashboardAfter.expenseTotalFcfa).toBe(51200);
  });
});
