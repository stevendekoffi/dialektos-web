import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LearnerProgressReportView } from "@/components/learners/learner-progress-report-view";
import { requirePermission } from "@/lib/auth/session";
import { getLearnerRepository, getOperationsRepository } from "@/lib/data";
import { parseProgressReportFilters } from "@/lib/validation/progress-report";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await requirePermission("learners:progress_report");
  const learnerRepo = getLearnerRepository(ctx.supabase);
  const learner = await learnerRepo.get(id);
  return {
    title: learner ? `${learner.fullName} — Progress Report` : "Learner not found",
  };
}

export default async function LearnerProgressReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const resolvedParams = await searchParams;
  const ctx = await requirePermission("learners:progress_report");

  const filters = parseProgressReportFilters(resolvedParams);
  const learnerRepo = getLearnerRepository(ctx.supabase);
  const opsRepo = getOperationsRepository(ctx.supabase);

  const [learner, report] = await Promise.all([
    learnerRepo.get(id),
    opsRepo.getLearnerProgressReport(id, filters),
  ]);

  if (!learner || !report) {
    notFound();
  }

  return (
    <LearnerProgressReportView
      learner={{
        id: learner.id,
        fullName: learner.fullName,
        email: learner.email,
        status: learner.status,
        englishLevel: learner.englishLevel,
      }}
      report={report}
    />
  );
}
