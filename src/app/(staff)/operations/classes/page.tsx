import type { Metadata } from "next";
import { ClassesWorkspace } from "@/components/operations/classes-workspace";
import { requirePermission } from "@/lib/auth/session";
import { getClassRepository, getOperationsRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Classes",
};

export const dynamic = "force-dynamic";

export default async function OperationsClassesPage() {
  const ctx = await requirePermission("operations:read");
  const classRepo = getClassRepository(ctx.supabase);
  const opsRepo = getOperationsRepository(ctx.supabase);

  const [classes, options] = await Promise.all([
    classRepo.list(),
    opsRepo.listOptions(),
  ]);

  const canWrite = ctx.user.permissions.includes("operations:write");

  return (
    <ClassesWorkspace classes={classes} options={options} canWrite={canWrite} />
  );
}
