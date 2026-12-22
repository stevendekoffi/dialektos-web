"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getClassRepository } from "@/lib/data";
import type { SchoolClass } from "@/lib/data/types";
import { classFormSchema, type ClassFormValues } from "@/lib/validation/classes";
import { assertValidRecordId } from "@/lib/validation/id";

export type ClassActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function revalidateClassRoutes() {
  revalidatePath("/operations/classes");
  revalidatePath("/operations/schedule");
  revalidatePath("/operations/attendance");
  revalidatePath("/learners");
}

function validateClassRelationIds(parsed: ClassFormValues): string | null {
  if (parsed.individualLearnerId) {
    const err = assertValidRecordId(parsed.individualLearnerId, "Learner");
    if (err) return err;
  }
  for (const slot of parsed.schedules) {
    if (slot.teacherId) {
      const err = assertValidRecordId(slot.teacherId, "Teacher");
      if (err) return err;
    }
  }
  return null;
}

export async function createClassAction(
  input: ClassFormValues
): Promise<ClassActionResult<SchoolClass>> {
  const parsed = classFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid class details.",
    };
  }

  const relErr = validateClassRelationIds(parsed.data);
  if (relErr) return { ok: false, error: relErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getClassRepository(ctx.supabase);
    const created = await repo.create(parsed.data);
    revalidateClassRoutes();
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to create class.",
    };
  }
}

export async function updateClassAction(
  id: string,
  input: ClassFormValues
): Promise<ClassActionResult<SchoolClass>> {
  const idErr = assertValidRecordId(id, "Class");
  if (idErr) return { ok: false, error: idErr };

  const parsed = classFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid class details.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const relErr = validateClassRelationIds(parsed.data);
    if (relErr) return { ok: false, error: relErr };
    const repo = getClassRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data);
    revalidateClassRoutes();
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update class.",
    };
  }
}

export async function deleteClassAction(
  id: string
): Promise<ClassActionResult<{ id: string }>> {
  const idErr = assertValidRecordId(id, "Class");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getClassRepository(ctx.supabase);
    await repo.remove(id);
    revalidateClassRoutes();
    return { ok: true, data: { id } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to delete class.",
    };
  }
}
