"use client";

import * as React from "react";
import { Download, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { ChurnLearnerDialog } from "@/components/learners/churn-learner-dialog";
import { LearnerFormDrawer } from "@/components/learners/learner-form";
import { LearnersFilters } from "@/components/learners/learners-filters";
import { LearnersTable } from "@/components/learners/learners-table";
import { PauseLearnerDialog } from "@/components/learners/pause-learner-dialog";
import { RecordCompletionDialog } from "@/components/learners/record-completion-dialog";
import { RenewSubscriptionDialog } from "@/components/learners/renew-subscription-dialog";
import { ResumeLearnerDialog } from "@/components/learners/resume-learner-dialog";
import { SendEmailDialog } from "@/components/learners/send-email-dialog";
import { Button } from "@/components/ui/button";
import type {
  LearnerOverview,
  PaginatedResult,
  Plan,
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
  canExport?: boolean;
}

export function LearnersWorkspace({
  result,
  filters,
  plans,
  teachers,
  canExport = false,
}: LearnersWorkspaceProps) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingLearner, setEditingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [renewDialogOpen, setRenewDialogOpen] = React.useState(false);
  const [renewingLearner, setRenewingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [completionDialogOpen, setCompletionDialogOpen] = React.useState(false);
  const [completingLearner, setCompletingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [emailDialogOpen, setEmailDialogOpen] = React.useState(false);
  const [emailingLearner, setEmailingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [pauseDialogOpen, setPauseDialogOpen] = React.useState(false);
  const [pausingLearner, setPausingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [resumeDialogOpen, setResumeDialogOpen] = React.useState(false);
  const [resumingLearner, setResumingLearner] =
    React.useState<LearnerOverview | null>(null);
  const [churnDialogOpen, setChurnDialogOpen] = React.useState(false);
  const [churningLearner, setChurningLearner] =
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
    setEditingLearner(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (learner: LearnerOverview) => {
    setEditingLearner(learner);
    setDrawerOpen(true);
  };

  const handleOpenRenew = (learner: LearnerOverview) => {
    setRenewingLearner(learner);
    setRenewDialogOpen(true);
  };

  const handleOpenCompletion = (learner: LearnerOverview) => {
    setCompletingLearner(learner);
    setCompletionDialogOpen(true);
  };

  const handleOpenSendCustomEmail = (learner: LearnerOverview) => {
    setEmailingLearner(learner);
    setEmailDialogOpen(true);
  };

  const handleOpenPause = (learner: LearnerOverview) => {
    setPausingLearner(learner);
    setPauseDialogOpen(true);
  };

  const handleOpenResume = (learner: LearnerOverview) => {
    setResumingLearner(learner);
    setResumeDialogOpen(true);
  };

  const handleOpenChurn = (learner: LearnerOverview) => {
    setChurningLearner(learner);
    setChurnDialogOpen(true);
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
        onEditLearner={handleOpenEdit}
        onRenewLearner={handleOpenRenew}
        onRecordCompletion={handleOpenCompletion}
        onPauseLearner={handleOpenPause}
        onResumeLearner={handleOpenResume}
        onChurnLearner={handleOpenChurn}
        onSendCustomEmail={handleOpenSendCustomEmail}
        onAddLearner={handleOpenAdd}
        onResetFilters={handleResetFilters}
      />

      <LearnerFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        learner={editingLearner}
        plans={plans}
        teachers={teachers}
      />

      <RenewSubscriptionDialog
        open={renewDialogOpen}
        onOpenChange={setRenewDialogOpen}
        learner={renewingLearner}
        plans={plans}
      />

      <RecordCompletionDialog
        open={completionDialogOpen}
        onOpenChange={setCompletionDialogOpen}
        learner={completingLearner}
      />

      <PauseLearnerDialog
        open={pauseDialogOpen}
        onOpenChange={setPauseDialogOpen}
        learner={pausingLearner}
      />

      <ResumeLearnerDialog
        open={resumeDialogOpen}
        onOpenChange={setResumeDialogOpen}
        learner={resumingLearner}
      />

      <ChurnLearnerDialog
        open={churnDialogOpen}
        onOpenChange={setChurnDialogOpen}
        learner={churningLearner}
      />

      <SendEmailDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        learner={emailingLearner}
      />
    </div>
  );
}
