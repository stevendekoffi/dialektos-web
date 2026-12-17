"use client";

import * as React from "react";
import { PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { resumeLearnerAction } from "@/app/(staff)/learners/actions";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LearnerOverview } from "@/lib/data/types";
import { formatFcfa } from "@/lib/domain/payment-methods";
import {
  addDaysToIso,
  formatAppDate,
  getTodayIsoInParis,
} from "@/lib/domain/renewal";

export interface ResumeLearnerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: LearnerOverview | null;
}

export function ResumeLearnerDialog({
  open,
  onOpenChange,
  learner,
}: ResumeLearnerDialogProps) {
  const [resumeDate, setResumeDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [frozenDays, setFrozenDays] = React.useState<string>("0");
  const [frozen2ndDays, setFrozen2ndDays] = React.useState<string>("");
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open && learner ? `${learner.id}:${learner.status}` : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (dialogKey !== prevKey) {
    setPrevKey(dialogKey);
    if (open && learner) {
      setResumeDate(getTodayIsoInParis());
      setFrozenDays(
        String(Math.max(0, learner.frozenDaysLeft ?? learner.daysLeft ?? 0))
      );
      setFrozen2ndDays(
        learner.frozenSecondPaymentDaysLeft !== null &&
          learner.frozenSecondPaymentDaysLeft !== undefined
          ? String(Math.max(0, learner.frozenSecondPaymentDaysLeft))
          : ""
      );
      setNote("");
      setError(null);
    }
  }

  if (!learner) return null;

  const isPaused = learner.status === "paused";
  const isChurn = learner.status === "churn";
  const parsedFrozenDays = Number.parseInt(frozenDays, 10);
  const validFrozenDays = Number.isFinite(parsedFrozenDays)
    ? Math.max(0, parsedFrozenDays)
    : 0;
  const parsedFrozen2nd = Number.parseInt(frozen2ndDays, 10);
  const validFrozen2nd = Number.isFinite(parsedFrozen2nd)
    ? Math.max(0, parsedFrozen2nd)
    : null;
  const hasPendingCompletion = learner.pendingCompletionFcfa > 0;

  const isValidResumeDate = /^\d{4}-\d{2}-\d{2}$/.test(resumeDate);
  const previewRenewal = isValidResumeDate
    ? addDaysToIso(resumeDate, validFrozenDays)
    : "—";
  const preview2ndDue =
    isValidResumeDate && hasPendingCompletion && validFrozen2nd !== null
      ? addDaysToIso(resumeDate, validFrozen2nd)
      : learner.pendingCompletionDueDate
        ? formatAppDate(learner.pendingCompletionDueDate)
        : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidResumeDate) {
      setError("Please enter a valid return date.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await resumeLearnerAction({
        id: learner.id,
        resumeDate,
        frozenDaysOverride: isPaused ? validFrozenDays : undefined,
        frozenSecondPaymentDaysOverride:
          isPaused && hasPendingCompletion && validFrozen2nd !== null
            ? validFrozen2nd
            : undefined,
        note,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(
        isPaused
          ? `${learner.fullName} resumed — renewal shifted to ${formatAppDate(res.data.renewalDate)}`
          : `${learner.fullName} reactivated`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isPaused ? "Resume learner from pause" : "Reactivate learner"}
          </DialogTitle>
          <DialogDescription>
            {isPaused
              ? `Restore frozen subscription days for ${learner.fullName} starting on their return date.`
              : `Bring ${learner.fullName} back to Active status and record their return in Activity Timeline.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          ) : null}

          {isChurn ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
              <p className="font-semibold">
                Previously churned
                {learner.churnedAt
                  ? ` on ${formatAppDate(learner.churnedAt)}`
                  : ""}
              </p>
              <p className="mt-0.5 text-amber-800">
                Reactivating will log &ldquo;Returned from churn&rdquo; in their
                history. Use <strong>Renew subscription</strong> if they are
                starting a new paid cycle.
              </p>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="resume-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Return / Reactivation date
            </label>
            <AppDateInput
              id="resume-date"
              value={resumeDate}
              onChange={setResumeDate}
              required
            />
          </div>

          {isPaused ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="resume-frozen-days"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Frozen subscription days
                  </label>
                  <Input
                    id="resume-frozen-days"
                    type="number"
                    min={0}
                    max={730}
                    value={frozenDays}
                    onChange={(e) => setFrozenDays(e.target.value)}
                  />
                </div>

                {hasPendingCompletion ? (
                  <div>
                    <label
                      htmlFor="resume-frozen-2nd"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      Frozen 2nd installment days
                    </label>
                    <Input
                      id="resume-frozen-2nd"
                      type="number"
                      min={0}
                      max={730}
                      value={frozen2ndDays}
                      onChange={(e) => setFrozen2ndDays(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-emerald-800">
                    New subscription renewal date:
                  </span>
                  <span className="font-mono font-semibold">
                    {formatAppDate(previewRenewal)}
                  </span>
                </div>
                {hasPendingCompletion && preview2ndDue ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-emerald-800">
                      New 2nd payment due ({formatFcfa(learner.pendingCompletionFcfa)}):
                    </span>
                    <span className="font-mono font-semibold">
                      {formatAppDate(preview2ndDue)}
                    </span>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          <div>
            <label
              htmlFor="resume-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Return note (optional)
            </label>
            <Input
              id="resume-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Back on regular weekly schedule"
            />
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              {isPending
                ? "Activating..."
                : isPaused
                  ? "Resume learner"
                  : "Reactivate learner"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
