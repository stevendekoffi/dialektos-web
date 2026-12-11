"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";
import type { Plan } from "@/lib/data/types";
import { assertValidRecordId } from "@/lib/validation/id";
import { planFormSchema, type PlanFormValues } from "@/lib/validation/plan";

export type PlanActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createPlanAction(
  input: PlanFormValues
): Promise<PlanActionResult<Plan>> {
  const parsed = planFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid plan details.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "plans:write");
    const repo = getLearnerRepository(ctx.supabase);
    const created = await repo.createPlan(parsed.data);
    revalidatePath("/plans");
    revalidatePath("/learners");
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to create plan.",
    };
  }
}

export async function updatePlanAction(
  id: string,
  input: PlanFormValues
): Promise<PlanActionResult<Plan>> {
  const idErr = assertValidRecordId(id, "Plan");
  if (idErr) return { ok: false, error: idErr };

  const parsed = planFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid plan details.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "plans:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.updatePlan(id, parsed.data);
    revalidatePath("/plans");
    revalidatePath("/learners");
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update plan.",
    };
  }
}
