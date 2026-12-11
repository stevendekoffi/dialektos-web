import type { Metadata } from "next";
import { PlansManager } from "@/components/plans/plans-manager";
import { requirePermission } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Plans",
};

export const dynamic = "force-dynamic";

export default async function PlansPage() {
  const ctx = await requirePermission("plans:read");
  const repo = getLearnerRepository(ctx.supabase);
  const plans = await repo.listPlans();

  return <PlansManager plans={plans} />;
}
