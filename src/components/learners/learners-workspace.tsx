"use client";

import * as React from "react";
import { Download, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { LearnerFormDrawer } from "@/components/learners/learner-form";
import { LearnersFilters } from "@/components/learners/learners-filters";
import { LearnersTable } from "@/components/learners/learners-table";
import { SendEmailDialog } from "@/components/learners/send-email-dialog";
import { Button } from "@/components/ui/button";
import type {
  LearnerOverview,
  PaginatedResult,
  Plan,
  SchoolClass,
  Teacher,
} from "@/lib/data/types";
import {
  buildLearnerQueryString,
  type LearnerFilters,
} from "@/lib/validation/filters";

export interface LearnersWorkspaceProps {
  result: PaginatedResult<LearnerOverview>;
  filters: LearnerFilters;
  plans: Plan[];
  teachers: Teacher[];
  classes?: SchoolClass[];
  canExport?: boolean;
}

export function LearnersWorkspace({
  result,
  filters,
  plans,
  teachers,
  classes = [],
  canExport = false,
}: LearnersWorkspaceProps) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = React.useState(false);
  const [emailingLearner, setEmailingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const exportHref = `/api/learners/export${buildLearnerQueryString({
    q: filters.q,
    level: filters.level,
    plan: filters.plan,
    country: filters.country,
    status: filters.status,
    renewal: filters.renewal,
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
      if (!response.ok) {
        throw new Error("Export failed");
      }

      const arrayBuffer = await response.arrayBuffer();
      const blob = new Blob([arrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      const filename =
        filenameMatch?.[1] ??
        `dialektos-learners-${new Date().toISOString().slice(0, 10)}.xlsx`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      toast.success(`Exported Excel file (${filename})`);
    } catch {
      toast.error("Unable to export Excel file. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenAdd = () => {
    setDrawerOpen(true);
  };

  const handleOpenSendCustomEmail = (learner: LearnerOverview) => {
    setEmailingLearner(learner);
    setEmailDialogOpen(true);
  };

  const handleResetFilters = () => {
    router.push("/learners");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Learners"
        description="Directory of enrolled English learners, CEFR proficiency levels, subscription plans, and account statuses."
        actions={
          <>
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
            <Button variant="primary" onClick={handleOpenAdd}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add learner
            </Button>
          </>
        }
      />

      <LearnersFilters
        filters={filters}
        shownCount={result.items.length}
        filteredTotal={result.total}
        plans={plans}
      />

      <LearnersTable
        result={result}
        filters={filters}
        onSendCustomEmail={handleOpenSendCustomEmail}
        onAddLearner={handleOpenAdd}
        onResetFilters={handleResetFilters}
      />

      <LearnerFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        learner={null}
        plans={plans}
        teachers={teachers}
        classes={classes}
      />

      <SendEmailDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        learner={emailingLearner}
      />
    </div>
  );
}
