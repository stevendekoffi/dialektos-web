import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TeacherPayrollWorkspace } from "@/components/finance/teacher-payroll-workspace";
import { isStaffRole, STAFF_ROLES } from "@/lib/auth/paths";
import {
  canAccessFinanceOperations,
  getFirstAllowedStaffPath,
} from "@/lib/auth/permissions";
import { requireRole } from "@/lib/auth/session";
import {
  getFinanceOperationsRepository,
  getTeacherPayrollRepository,
} from "@/lib/data";
import {
  parseFinanceOperationsFilters,
  parsePayrollTeacherId,
} from "@/lib/validation/finance";

export const metadata: Metadata = {
  title: "Teacher Payroll",
};

export const dynamic = "force-dynamic";

export default async function TeacherPayrollPage({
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
  const teacherId = parsePayrollTeacherId(resolvedParams);
  const filters = parseFinanceOperationsFilters(resolvedParams);

  const finOpsRepo = getFinanceOperationsRepository(ctx.supabase);
  const payrollRepo = getTeacherPayrollRepository(ctx.supabase);

  const [payrollData, periods] = await Promise.all([
    payrollRepo.getTeacherPayrollData({
      teacherId,
      from: filters.from,
      to: filters.to,
    }),
    finOpsRepo.listAvailablePeriods(),
  ]);

  return (
    <TeacherPayrollWorkspace
      data={payrollData}
      filters={filters}
      years={periods.years}
      months={periods.months}
      canWrite={ctx.user.permissions.includes("finance_ops:write")}
      canViewDashboard={ctx.user.permissions.includes("finance:read")}
    />
  );
}
