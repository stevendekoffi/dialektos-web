import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FinanceOperationsWorkspace } from "@/components/finance/finance-operations-workspace";
import { isStaffRole, STAFF_ROLES } from "@/lib/auth/paths";
import {
  canAccessFinanceOperations,
  getFirstAllowedStaffPath,
} from "@/lib/auth/permissions";
import { requireRole } from "@/lib/auth/session";
import { getFinanceOperationsRepository } from "@/lib/data";
import {
  parseFinanceOperationsFilters,
  parseFinanceOperationsTab,
} from "@/lib/validation/finance";

export const metadata: Metadata = {
  title: "Finance Operations",
};

export const dynamic = "force-dynamic";

export default async function FinanceOperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireRole(STAFF_ROLES);
  if (!canAccessFinanceOperations(ctx.user.permissions)) {
    redirect(
      isStaffRole(ctx.user.role)
        ? getFirstAllowedStaffPath(ctx.user.role, ctx.user.permissions)
        : "/learners"
    );
  }

  const resolvedParams = await searchParams;
  if (parseFinanceOperationsTab(resolvedParams) === "payroll") {
    redirect("/finance/operations/payroll");
  }

  const filters = parseFinanceOperationsFilters(resolvedParams);
  const repo = getFinanceOperationsRepository(ctx.supabase);

  const [result, periods] = await Promise.all([
    repo.list(filters),
    repo.listAvailablePeriods(),
  ]);

  return (
    <FinanceOperationsWorkspace
      result={result}
      filters={filters}
      years={periods.years}
      months={periods.months}
      canWrite={ctx.user.permissions.includes("finance_ops:write")}
      canExport={ctx.user.permissions.includes("finance_ops:export")}
      canViewDashboard={ctx.user.permissions.includes("finance:read")}
    />
  );
}
