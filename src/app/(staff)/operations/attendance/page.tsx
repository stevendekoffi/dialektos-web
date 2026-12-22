import type { Metadata } from "next";
import { AttendanceWorkspace } from "@/components/operations/attendance-workspace";
import { requirePermission } from "@/lib/auth/session";
import {
  getAttendanceRepository,
  getClassRepository,
  getOperationsRepository,
} from "@/lib/data";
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
  const classRepo = getClassRepository(ctx.supabase);

  const [result, periods, options, classes] = await Promise.all([
    attRepo.list(filters),
    attRepo.listAvailablePeriods(),
    opsRepo.listOptions(),
    classRepo.list({ activeOnly: true }),
  ]);

  const canWrite = ctx.user.permissions.includes("operations:write");

  return (
    <AttendanceWorkspace
      result={result}
      filters={filters}
      years={periods.years}
      months={periods.months}
      options={options}
      classes={classes}
      canWrite={canWrite}
    />
  );
}
