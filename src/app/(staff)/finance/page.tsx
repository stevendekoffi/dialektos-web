import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FinanceWorkspace } from "@/components/finance/finance-workspace";
import { isStaffRole, STAFF_ROLES } from "@/lib/auth/paths";
import {
  canAccessFinanceOperations,
  getFirstAllowedStaffPath,
} from "@/lib/auth/permissions";
import { requireRole } from "@/lib/auth/session";
import { getFinanceRepository, getLearnerRepository } from "@/lib/data";
import { parseFinanceFilters } from "@/lib/validation/finance";

export const metadata: Metadata = {
  title: "Finance",
};

export const dynamic = "force-dynamic";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireRole(STAFF_ROLES);
  if (!ctx.user.permissions.includes("finance:read")) {
    if (canAccessFinanceOperations(ctx.user.permissions)) {
      redirect("/finance/operations");
    }
    redirect(
      isStaffRole(ctx.user.role)
        ? getFirstAllowedStaffPath(ctx.user.role, ctx.user.permissions)
        : "/learners"
    );
  }

  const resolvedParams = await searchParams;
  const filters = parseFinanceFilters(resolvedParams);
  const financeRepo = getFinanceRepository(ctx.supabase);
  const learnerRepo = getLearnerRepository(ctx.supabase);

  const [summary, availableMonths, plans] = await Promise.all([
    financeRepo.getSummary(filters),
    financeRepo.listAvailableMonths(),
    learnerRepo.listPlans(),
  ]);

  return (
    <FinanceWorkspace
      summary={summary}
      filters={filters}
      availableMonths={availableMonths}
      plans={plans}
      canEditTransactions={ctx.user.permissions.includes("learners:write")}
      canAccessFinOps={canAccessFinanceOperations(ctx.user.permissions)}
    />
  );
}
