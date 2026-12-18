"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck, Download, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { ActionReportFormDrawer } from "@/components/operations/action-report-form";
import { OperationsFilters } from "@/components/operations/operations-filters";
import { OperationsTable } from "@/components/operations/operations-table";
import { Button } from "@/components/ui/button";
import type {
  ActionReport,
  OperationsOptions,
  PaginatedResult,
} from "@/lib/data/types";
import { formatAppDate } from "@/lib/domain/renewal";
import {
  buildOperationQueryString,
  type OperationFilters,
} from "@/lib/validation/operations";

export interface OperationsWorkspaceProps {
  result: PaginatedResult<ActionReport>;
  filters: OperationFilters;
  years: string[];
  months: string[];
  options: OperationsOptions;
  canWrite: boolean;
  canExport?: boolean;
}

export function OperationsWorkspace({
  result,
  filters,
  years,
  months,
  options,
  canWrite,
  canExport = false,
}: OperationsWorkspaceProps) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingReport, setEditingReport] =
    React.useState<ActionReport | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const exportHref = `/api/operations/export${buildOperationQueryString({
    year: filters.year,
    month: filters.month,
    from: filters.from,
    to: filters.to,
    q: filters.q,
    teacherId: filters.teacherId,
    learnerId: filters.learnerId,
    taskType: filters.taskType,
    callSubtype: filters.callSubtype,
    level: filters.level,
    sortField: filters.sortField,
    sortDir: filters.sortDir,
  })}`;

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const response = await fetch(exportHref, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Export failed");

      const arrayBuffer = await response.arrayBuffer();
      const blob = new Blob([arrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ??
        `dialektos-actions-report-${new Date().toISOString().slice(0, 10)}.xlsx`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      toast.success(`Exported Actions Report (${filename})`);
    } catch {
      toast.error("Unable to export Actions Report right now.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingReport(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (report: ActionReport) => {
    setEditingReport(report);
    setDrawerOpen(true);
  };

  const handleResetFilters = () => {
    router.push("/operations");
  };

  const periodLabel =
    filters.year === "all" && filters.month === "all"
      ? "All recorded dates"
      : `${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations — Actions Report"
        description={`Track calls, live sessions, workouts, week-end activities, and unit tests (${periodLabel}).`}
        actions={
          <>
            <Link
              href="/operations/attendance"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <CalendarCheck
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              Track Attendance
            </Link>
            {canExport ? (
              <Button
                variant="secondary"
                onClick={handleExportExcel}
                disabled={isExporting}
              >
                <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {isExporting ? "Exporting..." : "Export Excel"}
              </Button>
            ) : null}
            {canWrite ? (
              <Button variant="primary" onClick={handleOpenAdd}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add action
              </Button>
            ) : null}
          </>
        }
      />

      <OperationsFilters
        filters={filters}
        years={years}
        months={months}
        options={options}
        shownCount={result.items.length}
        filteredTotal={result.total}
        onResetFilters={handleResetFilters}
      />

      <OperationsTable
        result={result}
        filters={filters}
        canWrite={canWrite}
        onEditReport={handleOpenEdit}
        onAddReport={handleOpenAdd}
        onResetFilters={handleResetFilters}
      />

      <ActionReportFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        report={editingReport}
        options={options}
      />
    </div>
  );
}
