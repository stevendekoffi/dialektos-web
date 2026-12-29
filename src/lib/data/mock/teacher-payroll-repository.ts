import type {
  FinanceOperationEntry,
  MarkTeacherPayoutPaidInput,
  PayrollActionItem,
  PayrollTeacherSummary,
  RecordTeacherPayoutInput,
  SaveTeacherRatesInput,
  TeacherPayrollData,
  TeacherPayrollRepository,
} from "@/lib/data/types";
import type { ActionTaskType } from "@/lib/domain/operations";
import { createMockFinanceOperationsRepository } from "@/lib/data/mock/finance-operations-repository";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";
import {
  TEACHER_PAYOUT_CATEGORY,
  computePayoutTransactionFees,
} from "@/lib/domain/finance-ops";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

function createEmptyTaskRecord(): Record<ActionTaskType, number> {
  return {
    call: 0,
    live_session: 0,
    workout: 0,
    weekend_activity: 0,
    unit_test: 0,
  };
}

export function createMockTeacherPayrollRepository(
  customStore?: MockStore
): TeacherPayrollRepository {
  const store = customStore ?? getSharedMockStore();
  const finOpsRepo = createMockFinanceOperationsRepository(store);

  function getTeacherRatesRecord(teacherId: string): Record<ActionTaskType, number> {
    const record = createEmptyTaskRecord();
    for (const rate of store.teacherActionRates) {
      if (rate.teacherId === teacherId) {
        record[rate.taskType] = rate.rateFcfa;
      }
    }
    return record;
  }

  async function upsertRates(
    input: SaveTeacherRatesInput
  ): Promise<Record<ActionTaskType, number>> {
    const nowIso = new Date().toISOString();
    for (const item of input.rates) {
      const rateFcfa = Math.max(0, Math.round(item.rateFcfa));
      const existingIdx = store.teacherActionRates.findIndex(
        (r) => r.teacherId === input.teacherId && r.taskType === item.taskType
      );
      if (existingIdx >= 0) {
        store.teacherActionRates[existingIdx] = {
          teacherId: input.teacherId,
          taskType: item.taskType,
          rateFcfa,
          updatedAt: nowIso,
        };
      } else {
        store.teacherActionRates.push({
          teacherId: input.teacherId,
          taskType: item.taskType,
          rateFcfa,
          updatedAt: nowIso,
        });
      }
    }
    return getTeacherRatesRecord(input.teacherId);
  }

  return {
    async getTeacherPayrollData({
      teacherId,
      from,
      to,
    }): Promise<TeacherPayrollData> {
      const teachers: PayrollTeacherSummary[] = [...store.teachers]
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map((t) => ({
          id: t.id,
          fullName: t.fullName,
          email: t.email,
          status: t.status,
          paymentMethods: t.paymentMethods ?? [],
        }));

      const selectedTeacher =
        (teacherId ? teachers.find((t) => t.id === teacherId) : null) ?? null;

      const rates = selectedTeacher
        ? getTeacherRatesRecord(selectedTeacher.id)
        : createEmptyTaskRecord();
      const actionCounts = createEmptyTaskRecord();
      let actions: PayrollActionItem[] = [];
      let teacherPayouts: FinanceOperationEntry[] = [];

      const pendingPayouts = store.financeOperations
        .filter(
          (entry) =>
            entry.flow === "expense" && entry.payoutStatus === "pending"
        )
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate));

      if (selectedTeacher) {
        const matchedReports = store.actionReports
          .filter(
            (r) =>
              r.teacherId === selectedTeacher.id &&
              r.actionDate >= from &&
              r.actionDate <= to
          )
          .sort((a, b) => b.actionDate.localeCompare(a.actionDate));

        for (const report of matchedReports) {
          actionCounts[report.taskType] += 1;
        }

        actions = matchedReports.map((r) => ({
          id: r.id,
          actionDate: r.actionDate,
          taskType: r.taskType,
          callSubtype: r.callSubtype,
          participantLabel: r.participantLabel,
          cefrLevel: r.cefrLevel,
          topicComment: r.topicComment,
          totalScore: r.totalScore,
          maxScore: r.maxScore,
        }));

        teacherPayouts = store.financeOperations
          .filter(
            (entry) =>
              entry.flow === "expense" &&
              entry.payoutStatus !== "pending" &&
              entry.teacherId === selectedTeacher.id
          )
          .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
      }

      return {
        teachers,
        selectedTeacher,
        rates,
        actionCounts,
        actions,
        teacherPayouts,
        pendingPayouts,
      };
    },

    async saveTeacherRates(
      input: SaveTeacherRatesInput
    ): Promise<Record<ActionTaskType, number>> {
      return upsertRates(input);
    },

    async recordTeacherPayout(
      input: RecordTeacherPayoutInput,
      actorName = "Dialektos Staff"
    ): Promise<FinanceOperationEntry> {
      if (input.rates && input.rates.length > 0) {
        await upsertRates({
          teacherId: input.teacherId,
          rates: input.rates,
        });
      }

      const basePayoutFcfa = Math.max(0, Math.round(input.basePayoutFcfa));
      const totalPaidOutFcfa = Math.max(1, Math.round(input.totalPaidOutFcfa));
      const transactionFeesFcfa = computePayoutTransactionFees(
        basePayoutFcfa,
        totalPaidOutFcfa
      );

      return finOpsRepo.create(
        {
          flow: "expense",
          category: TEACHER_PAYOUT_CATEGORY,
          amountFcfa: totalPaidOutFcfa,
          entryDate: input.entryDate.slice(0, 10),
          counterparty: input.teacherName.trim(),
          paymentMethod: (input.paymentMethod ?? "").trim(),
          note: (input.note ?? "").trim(),
          teacherId: input.teacherId,
          payoutPeriod: input.payoutPeriod.trim(),
          basePayoutFcfa,
          transactionFeesFcfa,
          payoutStatus: input.payoutStatus ?? "paid",
        },
        actorName
      );
    },

    async markTeacherPayoutPaid(
      input: MarkTeacherPayoutPaidInput
    ): Promise<FinanceOperationEntry> {
      const basePayoutFcfa = Math.max(0, Math.round(input.basePayoutFcfa));
      const totalPaidOutFcfa = Math.max(1, Math.round(input.totalPaidOutFcfa));
      const transactionFeesFcfa = computePayoutTransactionFees(
        basePayoutFcfa,
        totalPaidOutFcfa
      );

      return finOpsRepo.update(input.id, {
        payoutStatus: "paid",
        basePayoutFcfa,
        amountFcfa: totalPaidOutFcfa,
        transactionFeesFcfa,
        entryDate: input.entryDate.slice(0, 10),
        paymentMethod: (input.paymentMethod ?? "").trim(),
        note: (input.note ?? "").trim(),
      });
    },
  };
}
