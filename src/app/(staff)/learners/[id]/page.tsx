import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LearnerDetailView } from "@/components/learners/learner-detail-view";
import { requirePermission } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await requirePermission("learners:read");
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
  const ctx = await requirePermission("learners:read");
  const repo = getLearnerRepository(ctx.supabase);
  const [learner, plans, teachers] = await Promise.all([
    repo.get(id),
    repo.listPlans(),
    repo.listTeachers(),
  ]);

  if (!learner) {
    notFound();
  }

  const canViewProgressReport = ctx.user.permissions.includes(
    "learners:progress_report"
  );

  return (
    <LearnerDetailView
      learner={learner}
      plans={plans}
      teachers={teachers}
      canViewProgressReport={canViewProgressReport}
    />
  );
}
