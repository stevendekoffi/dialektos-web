import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LearnerDetailView } from "@/components/learners/learner-detail-view";
import { canViewLearnerFinancials } from "@/lib/auth/permissions";
import { requireAnyPermission } from "@/lib/auth/session";
import {
  getClassRepository,
  getLearnerRepository,
} from "@/lib/data";
import { assertValidRecordId } from "@/lib/validation/id";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await requireAnyPermission(["learners:read", "learners:profile"]);
  if (assertValidRecordId(id, "Learner")) {
    return { title: "Learner not found" };
  }
  const repo = getLearnerRepository(ctx.supabase);
  const learner = await repo.get(id);
  return {
    title: learner ? learner.fullName : "Learner not found",
  };
}

export default async function LearnerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAnyPermission(["learners:read", "learners:profile"]);
  if (assertValidRecordId(id, "Learner")) {
    notFound();
  }
  const repo = getLearnerRepository(ctx.supabase);
  const classRepo = getClassRepository(ctx.supabase);

  const [learner, plans, teachers, classes] = await Promise.all([
    repo.get(id),
    repo.listPlans(),
    repo.listTeachers(),
    classRepo.list({ activeOnly: true }),
  ]);

  if (!learner) {
    notFound();
  }

  const perms = ctx.user.permissions;
  const canBrowseDirectory = perms.includes("learners:read");
  const canBrowseOperations = perms.includes("operations:read");
  const canWriteLearner = perms.includes("learners:write");
  const canViewFinancials = canViewLearnerFinancials(perms);
  const canViewProgressReport = perms.includes("learners:progress_report");

  // Never serialize payment amounts / billing ledger to users without financial access
  const safeLearner = canViewFinancials
    ? learner
    : {
        ...learner,
        pendingCompletionFcfa: 0,
        pendingCompletionDueDate: null,
        subscriptions: learner.subscriptions.map((sub) => ({
          ...sub,
          amountFcfa: 0,
          paidAmountFcfa: 0,
          remainingAmountFcfa: 0,
          secondPaymentDueDate: null,
          discountFcfa: 0,
          discountValue: 0,
          discountType: "none" as const,
          note: "",
        })),
        events: learner.events.filter((evt) => {
          if (evt.type === "renewal") return false;
          const combined = `${evt.fromValue ?? ""} ${evt.toValue ?? ""}`;
          return !/\bFCFA\b/i.test(combined);
        }),
      };

  return (
    <LearnerDetailView
      learner={safeLearner}
      plans={canViewFinancials ? plans : []}
      teachers={teachers}
      classes={classes}
      canBrowseDirectory={canBrowseDirectory}
      canBrowseOperations={canBrowseOperations}
      canWriteLearner={canWriteLearner}
      canViewFinancials={canViewFinancials}
      canViewProgressReport={canViewProgressReport}
    />
  );
}
