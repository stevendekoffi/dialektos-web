"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getTeacherRepository } from "@/lib/data";
import type { Teacher } from "@/lib/data/types";
import { assertValidRecordId } from "@/lib/validation/id";
import {
  teacherClassesUpdateSchema,
  teacherFormSchema,
  teacherPaymentMethodsUpdateSchema,
  teacherProfileUpdateSchema,
  teacherStatusUpdateSchema,
  type TeacherClassesUpdateValues,
  type TeacherFormValues,
  type TeacherPaymentMethodsUpdateValues,
  type TeacherProfileUpdateValues,
} from "@/lib/validation/teacher";

export type TeacherActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createTeacherAction(
  input: TeacherFormValues
): Promise<TeacherActionResult<Teacher>> {
  const parsed = teacherFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid teacher data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const created = await repo.create(parsed.data);
    revalidatePath("/teachers");
    revalidatePath("/learners");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to create teacher.",
    };
  }
}

export async function updateTeacherAction(
  id: string,
  input: TeacherFormValues
): Promise<TeacherActionResult<Teacher>> {
  const idErr = assertValidRecordId(id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = teacherFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid teacher data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data);
    revalidatePath("/teachers");
    revalidatePath(`/teachers/${id}`);
    revalidatePath("/learners");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update teacher.",
    };
  }
}

export async function updateTeacherClassesAction(
  id: string,
  input: TeacherClassesUpdateValues
): Promise<TeacherActionResult<Teacher>> {
  const idErr = assertValidRecordId(id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = teacherClassesUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid classes selection.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const updated = await repo.update(id, {
      classesTaught: parsed.data.classesTaught,
    });
    revalidatePath("/teachers");
    revalidatePath(`/teachers/${id}`);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to save classes.",
    };
  }
}

export async function updateTeacherPaymentMethodsAction(
  id: string,
  input: TeacherPaymentMethodsUpdateValues
): Promise<TeacherActionResult<Teacher>> {
  const idErr = assertValidRecordId(id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = teacherPaymentMethodsUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid payment methods selection.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const updated = await repo.update(id, {
      paymentMethods: parsed.data.paymentMethods,
    });
    revalidatePath("/teachers");
    revalidatePath(`/teachers/${id}`);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to save payment methods.",
    };
  }
}

export async function updateTeacherProfileDetailsAction(
  id: string,
  input: TeacherProfileUpdateValues
): Promise<TeacherActionResult<Teacher>> {
  const idErr = assertValidRecordId(id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  const parsed = teacherProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile update.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data);
    revalidatePath("/teachers");
    revalidatePath(`/teachers/${id}`);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to save classes and payment methods.",
    };
  }
}

export async function changeTeacherStatusAction(
  id: string,
  status: string
): Promise<TeacherActionResult<Teacher>> {
  const parsed = teacherStatusUpdateSchema.safeParse({ id, status });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid status update.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    const updated = await repo.changeStatus(parsed.data.id, parsed.data.status);
    revalidatePath("/teachers");
    revalidatePath(`/teachers/${id}`);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update teacher status.",
    };
  }
}

export async function deleteTeacherAction(
  id: string
): Promise<TeacherActionResult<void>> {
  const idErr = assertValidRecordId(id, "Teacher");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "teachers:write");
    const repo = getTeacherRepository(ctx.supabase);
    await repo.remove(id);
    revalidatePath("/teachers");
    revalidatePath("/learners");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to remove teacher.",
    };
  }
}
