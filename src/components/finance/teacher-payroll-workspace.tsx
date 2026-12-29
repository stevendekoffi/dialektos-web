"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { FinanceOperationDialog } from "@/components/finance/finance-operation-dialog";
import { TeacherPayrollPanel } from "@/components/finance/teacher-payroll-panel";
import { PageHeader } from "@/components/layout/page-header";
import type { FinanceOperationEntry, TeacherPayrollData } from "@/lib/data/types";
import { formatAppDate } from "@/lib/domain/renewal";
import type { FinanceOperationFilters } from "@/lib/validation/finance";

export interface TeacherPayrollWorkspaceProps {
  data: TeacherPayrollData;
  filters: FinanceOperationFilters;
  years: string[];
  months: string[];
  canWrite: boolean;
  canViewDashboard: boolean;
}

export function TeacherPayrollWorkspace({
  data,
  filters,
  years,
  months,
  canWrite,
  canViewDashboard,
}: TeacherPayrollWorkspaceProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingEntry, setEditingEntry] =
    React.useState<FinanceOperationEntry | null>(null);

  const openEditPayout = (entry: FinanceOperationEntry) => {
    setEditingEntry(entry);
    setDialogOpen(true);
  };

  const periodLabel =
    filters.year === "all" && filters.month === "all"
      ? "All recorded dates"
      : `${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}`;

  return (
    <div className="space-y-6">
      {canViewDashboard ? (
        <div>
          <Link
            href="/finance"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Finance Dashboard
          </Link>
        </div>
      ) : null}

      <PageHeader
        title="Teacher Payroll"
        description={`Calculate teacher payouts from Actions Report and reconcile transfer fees (${periodLabel}).`}
        actions={
          <Link
            href="/finance/operations"
            className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <ReceiptText className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Income &amp; Expenses
          </Link>
        }
      />

      <TeacherPayrollPanel
        data={data}
        filters={filters}
        years={years}
        months={months}
        canWrite={canWrite}
        onEditPayout={openEditPayout}
      />

      <FinanceOperationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialFlow="expense"
        entry={editingEntry}
      />
    </div>
  );
}
