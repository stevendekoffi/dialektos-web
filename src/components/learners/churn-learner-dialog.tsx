"use client";

import * as React from "react";
import { UserX } from "lucide-react";
import { toast } from "sonner";
import { churnLearnerAction } from "@/app/(staff)/learners/actions";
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
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";

export interface ChurnLearnerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: LearnerOverview | null;
}

export function ChurnLearnerDialog({
  open,
  onOpenChange,
  learner,
}: ChurnLearnerDialogProps) {
  const [churnDate, setChurnDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open && learner ? learner.id : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (dialogKey !== prevKey) {
    setPrevKey(dialogKey);
    if (open && learner) {
      setChurnDate(learner.churnedAt || getTodayIsoInParis());
      setNote("");
      setError(null);
    }
  }

  if (!learner) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(churnDate)) {
      setError("Please enter a valid churn date.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await churnLearnerAction({
        id: learner.id,
        churnDate,
        note,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(
        `${learner.fullName} marked as churn (${formatAppDate(churnDate)})`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Mark learner as churn</DialogTitle>
          <DialogDescription>
            Record the date{" "}
            <span className="font-medium text-slate-800">
              {learner.fullName}
            </span>{" "}
            stopped their program.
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

          <div>
            <label
              htmlFor="churn-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Churn date
            </label>
            <AppDateInput
              id="churn-date"
              value={churnDate}
              onChange={setChurnDate}
              required
            />
          </div>

          <div>
            <label
              htmlFor="churn-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Reason / note (optional)
            </label>
            <Input
              id="churn-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Completed objectives, budget freeze..."
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Day countdowns will stop, and they will no longer appear under{" "}
            <strong>Expiring</strong>, <strong>Expired</strong>, or{" "}
            <strong>Teachers &rarr; Assigned Learners</strong>. Payment &amp;
            Operations history remains preserved.
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={isPending}>
              <UserX className="h-4 w-4" aria-hidden="true" />
              {isPending ? "Updating..." : "Mark as churn"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
