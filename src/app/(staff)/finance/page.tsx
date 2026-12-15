import type { Metadata } from "next";
import { FinanceWorkspace } from "@/components/finance/finance-workspace";
import { requirePermission } from "@/lib/auth/session";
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
  const ctx = await requirePermission("finance:read");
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
    />
  );
}
