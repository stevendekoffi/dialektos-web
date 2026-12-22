import type { Metadata } from "next";
import { CheckinsWorkspace } from "@/components/operations/checkins-workspace";
import { canViewLearnerProfile } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getCheckinRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Check-ins",
};

export const dynamic = "force-dynamic";

export default async function OperationsCheckinsPage() {
  const ctx = await requirePermission("operations:read");
  const repo = getCheckinRepository(ctx.supabase);
  const data = await repo.getBoardData();

  const perms = ctx.user.permissions;
  const canWrite =
    perms.includes("operations:write") || perms.includes("learners:write");
  const canViewProfile = canViewLearnerProfile(perms);
  const canViewProgressReport = perms.includes("learners:progress_report");

  return (
    <CheckinsWorkspace
      data={data}
      canWrite={canWrite}
      canViewProfile={canViewProfile}
      canViewProgressReport={canViewProgressReport}
    />
  );
}
