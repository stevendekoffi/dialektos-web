import type { Metadata } from "next";
import { ScheduleWorkspace } from "@/components/operations/schedule-workspace";
import { requirePermission } from "@/lib/auth/session";
import { getClassRepository, getOperationsRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Class Schedule",
};

export const dynamic = "force-dynamic";

export default async function OperationsSchedulePage() {
  const ctx = await requirePermission("operations:read");
  const classRepo = getClassRepository(ctx.supabase);
  const opsRepo = getOperationsRepository(ctx.supabase);

  const [classes, options] = await Promise.all([
    classRepo.list({ activeOnly: true }),
    opsRepo.listOptions(),
  ]);

  return <ScheduleWorkspace classes={classes} options={options} />;
}
