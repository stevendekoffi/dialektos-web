import type { Metadata } from "next";
import { TeachersWorkspace } from "@/components/teachers/teachers-workspace";
import { requirePermission } from "@/lib/auth/session";
import { getTeacherRepository } from "@/lib/data";
import { parseTeacherFilters } from "@/lib/validation/teacher";

export const metadata: Metadata = {
  title: "Teachers",
};

export const dynamic = "force-dynamic";

export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requirePermission("teachers:read");
  const resolvedParams = await searchParams;
  const filters = parseTeacherFilters(resolvedParams);
  const repo = getTeacherRepository(ctx.supabase);
  const result = await repo.list(filters);

  return <TeachersWorkspace result={result} filters={filters} />;
}
