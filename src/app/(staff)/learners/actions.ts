"use server";

import { revalidatePath } from "next/cache";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireStaffAction } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";
import type { LearnerOverview } from "@/lib/data/types";
import { computeDiscountBreakdown } from "@/lib/domain/payment-methods";
import { assertValidRecordId } from "@/lib/validation/id";
import {
  churnLearnerSchema,
  learnerFormSchema,
  learnerRenewSchema,
  learnerStatusUpdateSchema,
  pauseLearnerSchema,
  recordCompletionSchema,
  resumeLearnerSchema,
  subscriptionUpdateSchema,
  type LearnerFormValues,
  type SubscriptionUpdateValues,
} from "@/lib/validation/learner";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createLearnerAction(
  input: LearnerFormValues
): Promise<ActionResult<LearnerOverview>> {
  const parsed = learnerFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid learner data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const planIdErr = assertValidRecordId(parsed.data.planId, "Plan");
    if (planIdErr) return { ok: false, error: planIdErr };
    if (parsed.data.teacherId) {
      const teacherIdErr = assertValidRecordId(parsed.data.teacherId, "Teacher");
      if (teacherIdErr) return { ok: false, error: teacherIdErr };
    }
    if (parsed.data.classId) {
      const classIdErr = assertValidRecordId(parsed.data.classId, "Class");
      if (classIdErr) return { ok: false, error: classIdErr };
    }

    const repo = getLearnerRepository(ctx.supabase);
    if (
      parsed.data.paymentMode === "installment" &&
      parsed.data.paidAmountFcfa !== undefined
    ) {
      const plans = await repo.listPlans();
      const targetPlan = plans.find((p) => p.id === parsed.data.planId);
      if (targetPlan) {
        const { netPriceFcfa } = computeDiscountBreakdown(
          targetPlan.priceAmount,
          parsed.data.discountType,
          parsed.data.discountValue
        );
        if (parsed.data.paidAmountFcfa > netPriceFcfa) {
          return {
            ok: false,
            error: "Paid amount cannot exceed the discounted plan price.",
          };
        }
      }
    }

    const created = await repo.create(parsed.data, ctx.user.fullName);
    revalidatePath("/learners");
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/operations/classes");
    revalidatePath("/operations/schedule");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to create learner.",
    };
  }
}

export async function updateLearnerAction(
  id: string,
  input: LearnerFormValues
): Promise<ActionResult<LearnerOverview>> {
  const idErr = assertValidRecordId(id, "Learner");
  if (idErr) {
    return { ok: false, error: idErr };
  }

  const parsed = learnerFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid learner data.",
    };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    if (parsed.data.teacherId) {
      const teacherIdErr = assertValidRecordId(parsed.data.teacherId, "Teacher");
      if (teacherIdErr) return { ok: false, error: teacherIdErr };
    }
    if (parsed.data.classId) {
      const classIdErr = assertValidRecordId(parsed.data.classId, "Class");
      if (classIdErr) return { ok: false, error: classIdErr };
    }
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.update(id, parsed.data, ctx.user.fullName);
    revalidatePath("/learners");
    revalidatePath(`/learners/${id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/operations/classes");
    revalidatePath("/operations/schedule");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update learner.",
    };
  }
}

export async function changeLearnerStatusAction(
  id: string,
  status: string
): Promise<ActionResult<LearnerOverview>> {
  const parsed = learnerStatusUpdateSchema.safeParse({ id, status });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid status update.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Learner");
  if (idErr) {
    return { ok: false, error: idErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.changeStatus(
      parsed.data.id,
      parsed.data.status,
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update status.",
    };
  }
}

export async function pauseLearnerAction(input: {
  id: string;
  pausedAt: string;
  pauseDays?: number;
  pauseUntil?: string;
  note?: string;
}): Promise<ActionResult<LearnerOverview>> {
  const parsed = pauseLearnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid pause details.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Learner");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.pauseLearner(
      parsed.data.id,
      {
        pausedAt: parsed.data.pausedAt,
        pauseDays: parsed.data.pauseDays,
        pauseUntil: parsed.data.pauseUntil,
        note: parsed.data.note,
      },
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/teachers");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to pause learner.",
    };
  }
}

export async function resumeLearnerAction(input: {
  id: string;
  resumeDate: string;
  frozenDaysOverride?: number;
  frozenSecondPaymentDaysOverride?: number | null;
  note?: string;
}): Promise<ActionResult<LearnerOverview>> {
  const parsed = resumeLearnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid resume details.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Learner");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.resumeLearner(
      parsed.data.id,
      {
        resumeDate: parsed.data.resumeDate,
        frozenDaysOverride: parsed.data.frozenDaysOverride,
        frozenSecondPaymentDaysOverride:
          parsed.data.frozenSecondPaymentDaysOverride,
        note: parsed.data.note,
      },
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/teachers");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to resume learner.",
    };
  }
}

export async function churnLearnerAction(input: {
  id: string;
  churnDate?: string;
  note?: string;
}): Promise<ActionResult<LearnerOverview>> {
  const parsed = churnLearnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid churn details.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Learner");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.churnLearner(
      parsed.data.id,
      {
        churnDate: parsed.data.churnDate,
        note: parsed.data.note,
      },
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/teachers");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to mark as churn.",
    };
  }
}

export async function renewLearnerSubscriptionAction(input: {
  id: string;
  planId?: string;
  englishLevel?: LearnerOverview["englishLevel"];
  startDate?: string;
  days: number;
  paymentMode?: "full" | "installment";
  paidAmountFcfa?: number;
  secondPaymentDueDate?: string | null;
  discountType?: "none" | "fixed" | "percent";
  discountValue?: number;
  note?: string;
}): Promise<ActionResult<LearnerOverview>> {
  const parsed = learnerRenewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid renewal request.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.id, "Learner");
  if (idErr) return { ok: false, error: idErr };
  if (parsed.data.planId) {
    const planIdErr = assertValidRecordId(parsed.data.planId, "Plan");
    if (planIdErr) return { ok: false, error: planIdErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    if (
      parsed.data.paymentMode === "installment" &&
      parsed.data.paidAmountFcfa !== undefined
    ) {
      const plans = await repo.listPlans();
      const existing = await repo.get(parsed.data.id);
      const targetPlanId = parsed.data.planId ?? existing?.planId;
      const targetPlan = plans.find((p) => p.id === targetPlanId);
      if (targetPlan) {
        const { netPriceFcfa } = computeDiscountBreakdown(
          targetPlan.priceAmount,
          parsed.data.discountType ?? "none",
          parsed.data.discountValue ?? 0
        );
        if (parsed.data.paidAmountFcfa > netPriceFcfa) {
          return {
            ok: false,
            error: "Paid amount cannot exceed the discounted plan price.",
          };
        }
      }
    }
    const updated = await repo.renewSubscription(
      parsed.data.id,
      {
        days: parsed.data.days,
        planId: parsed.data.planId,
        englishLevel: parsed.data.englishLevel,
        startDate: parsed.data.startDate,
        paymentMode: parsed.data.paymentMode,
        paidAmountFcfa: parsed.data.paidAmountFcfa,
        secondPaymentDueDate: parsed.data.secondPaymentDueDate,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        note: parsed.data.note,
      },
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.id}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to renew subscription.",
    };
  }
}

export async function updateSubscriptionAction(
  input: SubscriptionUpdateValues
): Promise<ActionResult<LearnerOverview>> {
  const parsed = subscriptionUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid transaction data.",
    };
  }

  const subIdErr = assertValidRecordId(parsed.data.subscriptionId, "Transaction");
  if (subIdErr) return { ok: false, error: subIdErr };
  const learnerIdErr = assertValidRecordId(parsed.data.learnerId, "Learner");
  if (learnerIdErr) return { ok: false, error: learnerIdErr };
  if (parsed.data.planId) {
    const planIdErr = assertValidRecordId(parsed.data.planId, "Plan");
    if (planIdErr) return { ok: false, error: planIdErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.updateSubscription(
      parsed.data.subscriptionId,
      {
        learnerId: parsed.data.learnerId,
        planId: parsed.data.planId,
        cefrLevel: parsed.data.cefrLevel,
        startDate: parsed.data.startDate,
        renewalDate: parsed.data.renewalDate,
        paidAmountFcfa: parsed.data.paidAmountFcfa,
        remainingAmountFcfa: parsed.data.remainingAmountFcfa,
        secondPaymentDueDate: parsed.data.secondPaymentDueDate,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        note: parsed.data.note,
      },
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.learnerId}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to update transaction.",
    };
  }
}

export async function recordCompletionAction(input: {
  learnerId: string;
  paymentDate?: string;
}): Promise<ActionResult<LearnerOverview>> {
  const parsed = recordCompletionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid completion request.",
    };
  }

  const idErr = assertValidRecordId(parsed.data.learnerId, "Learner");
  if (idErr) return { ok: false, error: idErr };

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    const updated = await repo.recordCompletion(
      parsed.data.learnerId,
      parsed.data.paymentDate,
      ctx.user.fullName
    );
    revalidatePath("/learners");
    revalidatePath(`/learners/${parsed.data.learnerId}`);
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to record completion payment.",
    };
  }
}

export async function deleteLearnerAction(
  id: string
): Promise<ActionResult<void>> {
  const idErr = assertValidRecordId(id, "Learner");
  if (idErr) {
    return { ok: false, error: idErr };
  }

  try {
    const ctx = await requireStaffAction(STAFF_ROLES, "learners:write");
    const repo = getLearnerRepository(ctx.supabase);
    await repo.remove(id);
    revalidatePath("/learners");
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to delete learner.",
    };
  }
}
