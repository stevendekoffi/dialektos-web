"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireAnyStaffAction } from "@/lib/auth/session";
import { getCheckinRepository } from "@/lib/data";
import type { LearnerCheckin } from "@/lib/data/types";
import {
  bulkMarkCheckinsSchema,
  markCheckinSchema,
  type BulkMarkCheckinsValues,
  type MarkCheckinValues,
} from "@/lib/validation/checkins";
import { assertValidRecordId } from "@/lib/validation/id";

export type CheckinActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function markCheckinAction(
  input: MarkCheckinValues
): Promise<CheckinActionResult<LearnerCheckin>> {
  const parsed = markCheckinSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid check-in data.",
    };
  }

  const learnerErr = assertValidRecordId(parsed.data.learnerId, "Learner");
  if (learnerErr) return { ok: false, error: learnerErr };
  const subErr = assertValidRecordId(
    parsed.data.subscriptionId,
    "Subscription"
  );
  if (subErr) return { ok: false, error: subErr };

  try {
    const ctx = await requireAnyStaffAction(STAFF_ROLES, [
      "operations:write",
      "learners:write",
    ]);
    const repo = getCheckinRepository(ctx.supabase);
    const created = await repo.markCheckedIn(parsed.data, ctx.user.fullName);

    revalidatePath("/operations");
    revalidatePath("/operations/check-ins");
    revalidatePath(`/learners/${parsed.data.learnerId}`);
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to record check-in.",
    };
  }
}

export async function bulkMarkCheckinsAction(
  input: BulkMarkCheckinsValues
): Promise<CheckinActionResult<LearnerCheckin[]>> {
  const parsed = bulkMarkCheckinsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bulk check-in data.",
    };
  }

  for (const item of parsed.data.items) {
    const learnerErr = assertValidRecordId(item.learnerId, "Learner");
    if (learnerErr) return { ok: false, error: learnerErr };
    const subErr = assertValidRecordId(item.subscriptionId, "Subscription");
    if (subErr) return { ok: false, error: subErr };
  }

  try {
    const ctx = await requireAnyStaffAction(STAFF_ROLES, [
      "operations:write",
      "learners:write",
    ]);
    const repo = getCheckinRepository(ctx.supabase);
    const created = await repo.markManyCheckedIn(
      parsed.data,
      ctx.user.fullName
    );

    revalidatePath("/operations");
    revalidatePath("/operations/check-ins");
    const uniqueLearnerIds = Array.from(
      new Set(parsed.data.items.map((item) => item.learnerId))
    );
    for (const id of uniqueLearnerIds) {
      revalidatePath(`/learners/${id}`);
    }
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to record selected check-ins.",
    };
  }
}

export async function undoCheckinAction(
  checkinId: string,
  learnerId?: string
): Promise<CheckinActionResult<{ id: string }>> {
  const idErr = assertValidRecordId(checkinId, "Check-in");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireAnyStaffAction(STAFF_ROLES, [
      "operations:write",
      "learners:write",
    ]);
    const repo = getCheckinRepository(ctx.supabase);
    await repo.undoCheckin(checkinId);

    revalidatePath("/operations");
    revalidatePath("/operations/check-ins");
    if (learnerId) {
      revalidatePath(`/learners/${learnerId}`);
    }
    return { ok: true, data: { id: checkinId } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to undo check-in.",
    };
  }
}
