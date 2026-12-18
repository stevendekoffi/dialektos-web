import type { Metadata } from "next";
import { AttendanceWorkspace } from "@/components/operations/attendance-workspace";
import { requirePermission } from "@/lib/auth/session";
import { getAttendanceRepository, getOperationsRepository } from "@/lib/data";
import { parseAttendanceFilters } from "@/lib/validation/attendance";

export const metadata: Metadata = {
  title: "Live Sessions Attendance",
};

export const dynamic = "force-dynamic";

export default async function OperationsAttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requirePermission("operations:read");
  const resolvedParams = await searchParams;
  const filters = parseAttendanceFilters(resolvedParams);
  const attRepo = getAttendanceRepository(ctx.supabase);
  const opsRepo = getOperationsRepository(ctx.supabase);

  const [result, periods, options] = await Promise.all([
    attRepo.list(filters),
    attRepo.listAvailablePeriods(),
    opsRepo.listOptions(),
  ]);

  const canWrite = ctx.user.permissions.includes("operations:write");

  return (
    <AttendanceWorkspace
      result={result}
      filters={filters}
      years={periods.years}
      months={periods.months}
      options={options}
      canWrite={canWrite}
    />
  );
}
