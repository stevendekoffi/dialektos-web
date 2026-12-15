"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getOperationsRepository } from "@/lib/data";
import type { ActionReport } from "@/lib/data/types";
import { assertValidRecordId } from "@/lib/validation/id";
import {
  actionReportFormSchema,
  type ActionReportFormValues,
} from "@/lib/validation/operations";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createActionReportAction(
  input: ActionReportFormValues
): Promise<ActionResult<ActionReport>> {
  const parsed = actionReportFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid action report data.",
    };
  }

  if (parsed.data.teacherId) {
    const teacherErr = assertValidRecordId(parsed.data.teacherId, "Teacher");
    if (teacherErr) return { ok: false, error: teacherErr };
  }
  if (parsed.data.learnerId) {
    const learnerErr = assertValidRecordId(parsed.data.learnerId, "Learner");
    if (learnerErr) return { ok: false, error: learnerErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getOperationsRepository(ctx.supabase);
    const created = await repo.create(parsed.data);
    revalidatePath("/operations");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to log action report.",
    };
  }
}

export async function updateActionReportAction(
  id: string,
  input: ActionReportFormValues
): Promise<ActionResult<ActionReport>> {
  const idErr = assertValidRecordId(id, "Action report");
  if (idErr) return { ok: false, error: idErr };

  const parsed = actionReportFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid action report data.",
    };
  }

  if (parsed.data.teacherId) {
    const teacherErr = assertValidRecordId(parsed.data.teacherId, "Teacher");
    if (teacherErr) return { ok: false, error: teacherErr };
  }
  if (parsed.data.learnerId) {
    const learnerErr = assertValidRecordId(parsed.data.learnerId, "Learner");
    if (learnerErr) return { ok: false, error: learnerErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getOperationsRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data);
    revalidatePath("/operations");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update action report.",
    };
  }
}

export async function deleteActionReportAction(
  id: string
): Promise<ActionResult> {
  const idErr = assertValidRecordId(id, "Action report");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getOperationsRepository(ctx.supabase);
    await repo.remove(id);
    revalidatePath("/operations");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to delete action report.",
    };
  }
}
