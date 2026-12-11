import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TeacherDetailView } from "@/components/teachers/teacher-detail-view";
import { requirePermission } from "@/lib/auth/session";
import { getTeacherRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await requirePermission("teachers:read");
  const repo = getTeacherRepository(ctx.supabase);
  const teacher = await repo.get(id);
  return {
    title: teacher ? teacher.fullName : "Teacher not found",
  };
}

export default async function TeacherDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requirePermission("teachers:read");
  const repo = getTeacherRepository(ctx.supabase);
  const teacher = await repo.get(id);

  if (!teacher) {
    notFound();
  }

  return <TeacherDetailView teacher={teacher} />;
}
