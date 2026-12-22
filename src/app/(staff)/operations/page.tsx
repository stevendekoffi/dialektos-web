import type { Metadata } from "next";
import { OperationsWorkspace } from "@/components/operations/operations-workspace";
import { requirePermission } from "@/lib/auth/session";
import {
  getCheckinRepository,
  getOperationsRepository,
} from "@/lib/data";
import { parseOperationFilters } from "@/lib/validation/operations";

export const metadata: Metadata = {
  title: "Operations",
};

export const dynamic = "force-dynamic";

export default async function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requirePermission("operations:read");
  const resolvedParams = await searchParams;
  const filters = parseOperationFilters(resolvedParams);
  const repo = getOperationsRepository(ctx.supabase);
  const checkinRepo = getCheckinRepository(ctx.supabase);

  const [result, periods, options, checkinsBoard] = await Promise.all([
    repo.list(filters),
    repo.listAvailablePeriods(),
    repo.listOptions(),
    checkinRepo.getBoardData(),
  ]);

  const canWrite = ctx.user.permissions.includes("operations:write");
  const canExport = ctx.user.permissions.includes("operations:export");

  return (
    <OperationsWorkspace
      result={result}
      filters={filters}
      years={periods.years}
      months={periods.months}
      options={options}
      canWrite={canWrite}
      canExport={canExport}
      dueCheckinsCount={checkinsBoard.counts.dueTotal}
    />
  );
}
