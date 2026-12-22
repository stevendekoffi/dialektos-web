import type { Metadata } from "next";
import { LearnersWorkspace } from "@/components/learners/learners-workspace";
import { requirePermission } from "@/lib/auth/session";
import { getClassRepository, getLearnerRepository } from "@/lib/data";
import { parseLearnerFilters } from "@/lib/validation/filters";

export const metadata: Metadata = {
  title: "Learners",
  description:
    "Directory of enrolled English learners, CEFR proficiency levels, subscription plans, and account statuses.",
};

export const dynamic = "force-dynamic";

interface LearnersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LearnersPage({
  searchParams,
}: LearnersPageProps) {
  const ctx = await requirePermission("learners:read");
  const resolvedParams = await searchParams;
  const filters = parseLearnerFilters(resolvedParams);
  const repo = getLearnerRepository(ctx.supabase);
  const classRepo = getClassRepository(ctx.supabase);

  const [result, plans, teachers, classes] = await Promise.all([
    repo.list(filters),
    repo.listPlans(),
    repo.listTeachers(),
    classRepo.list({ activeOnly: true }),
  ]);

  const canExport = ctx.user.permissions.includes("learners:export");

  return (
    <LearnersWorkspace
      result={result}
      filters={filters}
      plans={plans}
      teachers={teachers}
      classes={classes}
      canExport={canExport}
    />
  );
}
