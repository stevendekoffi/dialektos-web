import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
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
import { createSupabaseFinanceOperationsRepository } from "@/lib/data/supabase/finance-operations-repository";
import type { CefrLevel } from "@/lib/domain/cefr";
import {
  TEACHER_PAYOUT_CATEGORY,
  computePayoutTransactionFees,
  type FinanceOperationFlow,
} from "@/lib/domain/finance-ops";
import type {
  ActionTaskType,
  CallSubtype,
} from "@/lib/domain/operations";
import type { PaymentMethod } from "@/lib/domain/payment-methods";
import type { TeacherStatus } from "@/lib/validation/teacher";

function createEmptyTaskRecord(): Record<ActionTaskType, number> {
  return {
    call: 0,
    live_session: 0,
    workout: 0,
    weekend_activity: 0,
    unit_test: 0,
  };
}

function mapPayoutEntry(
  row: Database["public"]["Tables"]["finance_operations_entries"]["Row"]
): FinanceOperationEntry {
  return {
    id: row.id,
    flow: row.flow as FinanceOperationFlow,
    category: row.category,
    amountFcfa: Number(row.amount_fcfa),
    entryDate: row.entry_date.slice(0, 10),
    counterparty: row.counterparty ?? "",
    paymentMethod: row.payment_method ?? "",
    note: row.note ?? "",
    teacherId: row.teacher_id ?? null,
    payoutPeriod: row.payout_period ?? "",
    basePayoutFcfa:
      row.base_payout_fcfa != null ? Number(row.base_payout_fcfa) : null,
    transactionFeesFcfa: Number(row.transaction_fees_fcfa ?? 0),
    payoutStatus: row.payout_status === "pending" ? "pending" : "paid",
    createdByName: row.created_by_name ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createSupabaseTeacherPayrollRepository(
  supabase: SupabaseClient<Database>
): TeacherPayrollRepository {
  const finOpsRepo = createSupabaseFinanceOperationsRepository(supabase);

  async function fetchTeacherRatesRecord(
    teacherId: string
  ): Promise<Record<ActionTaskType, number>> {
    const { data, error } = await supabase
      .from("teacher_action_rates")
      .select("task_type, rate_fcfa")
      .eq("teacher_id", teacherId);

    if (error) {
      throw new Error(`Failed to fetch teacher rates: ${error.message}`);
    }

    const record = createEmptyTaskRecord();
    for (const row of data ?? []) {
      const taskType = row.task_type as ActionTaskType;
      if (taskType in record) {
        record[taskType] = Number(row.rate_fcfa ?? 0);
      }
    }
    return record;
  }

  async function upsertRates(
    input: SaveTeacherRatesInput
  ): Promise<Record<ActionTaskType, number>> {
    if (input.rates.length > 0) {
      const payload = input.rates.map((r) => ({
        teacher_id: input.teacherId,
        task_type: r.taskType,
        rate_fcfa: Math.max(0, Math.round(r.rateFcfa)),
      }));

      const { error } = await supabase
        .from("teacher_action_rates")
        .upsert(payload, { onConflict: "teacher_id,task_type" });

      if (error) {
        throw new Error(`Failed to save teacher rates: ${error.message}`);
      }
    }

    return fetchTeacherRatesRecord(input.teacherId);
  }

  return {
    async getTeacherPayrollData({
      teacherId,
      from,
      to,
    }): Promise<TeacherPayrollData> {
      const [teachersRes, methodsRes, pendingRes] = await Promise.all([
        supabase
          .from("teachers")
          .select("id, full_name, email, status")
          .order("full_name", { ascending: true }),
        supabase
          .from("teacher_payment_methods")
          .select("teacher_id, method, phone_number"),
        supabase
          .from("finance_operations_entries")
          .select("*")
          .eq("flow", "expense")
          .eq("payout_status", "pending")
          .order("entry_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      if (teachersRes.error) {
        throw new Error(
          `Failed to load teachers for payroll: ${teachersRes.error.message}`
        );
      }
      if (pendingRes.error) {
        throw new Error(
          `Failed to load pending teacher payouts: ${pendingRes.error.message}`
        );
      }

      const pendingPayouts = (pendingRes.data ?? []).map(mapPayoutEntry);

      const methodsByTeacher = new Map<
        string,
        Array<{ method: PaymentMethod; phoneNumber: string }>
      >();
      for (const row of methodsRes.data ?? []) {
        const list = methodsByTeacher.get(row.teacher_id) ?? [];
        list.push({
          method: row.method as PaymentMethod,
          phoneNumber: row.phone_number ?? "",
        });
        methodsByTeacher.set(row.teacher_id, list);
      }

      const teachers: PayrollTeacherSummary[] = (teachersRes.data ?? []).map(
        (t) => ({
          id: t.id,
          fullName: t.full_name,
          email: t.email,
          status: t.status as TeacherStatus,
          paymentMethods: methodsByTeacher.get(t.id) ?? [],
        })
      );

      const selectedTeacher =
        (teacherId ? teachers.find((t) => t.id === teacherId) : null) ?? null;

      if (!selectedTeacher) {
        return {
          teachers,
          selectedTeacher: null,
          rates: createEmptyTaskRecord(),
          actionCounts: createEmptyTaskRecord(),
          actions: [],
          teacherPayouts: [],
          pendingPayouts,
        };
      }

      const [rates, actionsRes, payoutsRes] = await Promise.all([
        fetchTeacherRatesRecord(selectedTeacher.id),
        supabase
          .from("action_reports")
          .select(
            "id, action_date, task_type, call_subtype, participant_label, cefr_level, topic_comment, total_score, max_score"
          )
          .eq("teacher_id", selectedTeacher.id)
          .gte("action_date", from)
          .lte("action_date", to)
          .order("action_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("finance_operations_entries")
          .select("*")
          .eq("teacher_id", selectedTeacher.id)
          .eq("flow", "expense")
          .eq("payout_status", "paid")
          .order("entry_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      if (actionsRes.error) {
        throw new Error(
          `Failed to load teacher actions for payroll: ${actionsRes.error.message}`
        );
      }
      if (payoutsRes.error) {
        throw new Error(
          `Failed to load teacher payouts: ${payoutsRes.error.message}`
        );
      }

      const actionCounts = createEmptyTaskRecord();
      const actions: PayrollActionItem[] = (actionsRes.data ?? []).map((row) => {
        const taskType = row.task_type as ActionTaskType;
        if (taskType in actionCounts) {
          actionCounts[taskType] += 1;
        }
        return {
          id: row.id,
          actionDate: row.action_date.slice(0, 10),
          taskType,
          callSubtype: (row.call_subtype as CallSubtype | null) ?? null,
          participantLabel: row.participant_label,
          cefrLevel: (row.cefr_level as CefrLevel | null) ?? null,
          topicComment: row.topic_comment ?? "",
          totalScore: row.total_score != null ? Number(row.total_score) : null,
          maxScore: row.max_score != null ? Number(row.max_score) : null,
        };
      });

      const teacherPayouts: FinanceOperationEntry[] = (payoutsRes.data ?? []).map(
        mapPayoutEntry
      );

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
