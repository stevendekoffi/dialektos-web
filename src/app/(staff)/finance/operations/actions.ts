"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import {
  getFinanceOperationsRepository,
  getTeacherPayrollRepository,
} from "@/lib/data";
import type { FinanceOperationEntry } from "@/lib/data/types";
import type { ActionTaskType } from "@/lib/domain/operations";
import { assertValidRecordId } from "@/lib/validation/id";
import {
  financeOperationFormSchema,
  markTeacherPayoutPaidSchema,
  recordTeacherPayoutSchema,
  saveTeacherRatesSchema,
  type FinanceOperationFormValues,
  type MarkTeacherPayoutPaidFormValues,
  type RecordTeacherPayoutFormValues,
  type SaveTeacherRatesFormValues,
} from "@/lib/validation/finance";

export type FinanceOpsActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createFinanceOperationAction(
  input: FinanceOperationFormValues
): Promise<FinanceOpsActionResult<FinanceOperationEntry>> {
  const parsed = financeOperationFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid entry data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getFinanceOperationsRepository(ctx.supabase);
    const created = await repo.create(parsed.data, ctx.user.fullName);
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    revalidatePath("/finance");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to save finance operation entry.",
    };
  }
}

export async function updateFinanceOperationAction(
  id: string,
  input: FinanceOperationFormValues
): Promise<FinanceOpsActionResult<FinanceOperationEntry>> {
  const idErr = assertValidRecordId(id, "Entry");
  if (idErr) return { ok: false, error: idErr };

  const parsed = financeOperationFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid entry data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getFinanceOperationsRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data);
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    revalidatePath("/finance");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to update finance operation entry.",
    };
  }
}

export async function deleteFinanceOperationAction(
  id: string
): Promise<FinanceOpsActionResult<{ id: string }>> {
  const idErr = assertValidRecordId(id, "Entry");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getFinanceOperationsRepository(ctx.supabase);
    await repo.remove(id);
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    revalidatePath("/finance");
    return { ok: true, data: { id } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to delete finance operation entry.",
    };
  }
}

export async function saveTeacherRatesAction(
  input: SaveTeacherRatesFormValues
): Promise<FinanceOpsActionResult<Record<ActionTaskType, number>>> {
  const idErr = assertValidRecordId(input.teacherId, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = saveTeacherRatesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid teacher rates.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getTeacherPayrollRepository(ctx.supabase);
    const updatedRates = await repo.saveTeacherRates(parsed.data);
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    return { ok: true, data: updatedRates };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to save teacher action rates.",
    };
  }
}

export async function recordTeacherPayoutAction(
  input: RecordTeacherPayoutFormValues
): Promise<FinanceOpsActionResult<FinanceOperationEntry>> {
  const idErr = assertValidRecordId(input.teacherId, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = recordTeacherPayoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid teacher payout data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getTeacherPayrollRepository(ctx.supabase);
    const created = await repo.recordTeacherPayout(
      parsed.data,
      ctx.user.fullName
    );
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    revalidatePath("/finance");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to record teacher payout.",
    };
  }
}

export async function markTeacherPayoutPaidAction(
  input: MarkTeacherPayoutPaidFormValues
): Promise<FinanceOpsActionResult<FinanceOperationEntry>> {
  const idErr = assertValidRecordId(input.id, "Payout");
  if (idErr) return { ok: false, error: idErr };

  const parsed = markTeacherPayoutPaidSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payout completion data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "finance_ops:write");
    const repo = getTeacherPayrollRepository(ctx.supabase);
    const updated = await repo.markTeacherPayoutPaid(parsed.data);
    revalidatePath("/finance/operations");
    revalidatePath("/finance/operations/payroll");
    revalidatePath("/finance");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to mark teacher payout as paid.",
    };
  }
}
