"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getAttendanceRepository } from "@/lib/data";
import type { LiveSessionAttendance } from "@/lib/data/types";
import {
  attendanceFormSchema,
  type AttendanceFormValues,
} from "@/lib/validation/attendance";
import { assertValidRecordId } from "@/lib/validation/id";

export type AttendanceActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function revalidateAttendanceRoutes(learnerIds: string[]) {
  revalidatePath("/operations/attendance");
  revalidatePath("/operations");
  for (const id of learnerIds) {
    if (id) {
      revalidatePath(`/learners/${id}/report`);
    }
  }
}

export async function createAttendanceAction(
  input: AttendanceFormValues
): Promise<AttendanceActionResult<LiveSessionAttendance>> {
  const parsed = attendanceFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid attendance sheet data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    if (parsed.data.classId) {
      const classIdErr = assertValidRecordId(parsed.data.classId, "Class");
      if (classIdErr) return { ok: false, error: classIdErr };
    }
    const repo = getAttendanceRepository(ctx.supabase);
    const created = await repo.create(parsed.data);
    revalidateAttendanceRoutes(parsed.data.entries.map((e) => e.learnerId));
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to save attendance sheet.",
    };
  }
}

export async function updateAttendanceAction(
  id: string,
  input: AttendanceFormValues
): Promise<AttendanceActionResult<LiveSessionAttendance>> {
  const idErr = assertValidRecordId(id, "Attendance sheet");
  if (idErr) return { ok: false, error: idErr };

  const parsed = attendanceFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid attendance sheet data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    if (parsed.data.classId) {
      const classIdErr = assertValidRecordId(parsed.data.classId, "Class");
      if (classIdErr) return { ok: false, error: classIdErr };
    }
    const repo = getAttendanceRepository(ctx.supabase);
    const existing = await repo.get(id);
    const updated = await repo.update(id, parsed.data);
    const affectedLearners = Array.from(
      new Set([
        ...(existing?.entries.map((e) => e.learnerId) ?? []),
        ...parsed.data.entries.map((e) => e.learnerId),
      ])
    );
    revalidateAttendanceRoutes(affectedLearners);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to update attendance sheet.",
    };
  }
}

export async function deleteAttendanceAction(
  id: string
): Promise<AttendanceActionResult<{ id: string }>> {
  const idErr = assertValidRecordId(id, "Attendance sheet");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "operations:write");
    const repo = getAttendanceRepository(ctx.supabase);
    const existing = await repo.get(id);
    await repo.remove(id);
    revalidateAttendanceRoutes(
      existing?.entries.map((e) => e.learnerId) ?? []
    );
    return { ok: true, data: { id } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to delete attendance sheet.",
    };
  }
}
