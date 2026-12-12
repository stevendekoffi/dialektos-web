"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { recordCompletionAction } from "@/app/(staff)/learners/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppDateInput } from "@/components/ui/date-input";
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export interface RecordCompletionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: {
    id: string;
    fullName: string;
    email: string;
    planName: string;
    pendingCompletionFcfa: number;
    pendingCompletionDueDate: string | null;
  } | null;
}

export function RecordCompletionDialog({
  open,
  onOpenChange,
  learner,
}: RecordCompletionDialogProps) {
  const [paymentDate, setPaymentDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [prevOpen, setPrevOpen] = React.useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setPaymentDate(getTodayIsoInParis());
      setError(null);
    }
  }

  if (!learner) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await recordCompletionAction({
        learnerId: learner.id,
        paymentDate,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(
        `Completion of ${formatFcfa(learner.pendingCompletionFcfa)} recorded for ${learner.fullName}`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record installment completion</DialogTitle>
          <DialogDescription>
            Settle the remaining subscription balance for{" "}
            <span className="font-medium text-slate-700">
              {learner.fullName}
            </span>{" "}
            ({learner.planName}).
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

          <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-amber-800">
                Remaining balance due
              </p>
              {learner.pendingCompletionDueDate ? (
                <p className="text-[11px] text-amber-700">
                  Due date:{" "}
                  <span className="font-mono">
                    {formatAppDate(learner.pendingCompletionDueDate)}
                  </span>
                </p>
              ) : null}
            </div>
            <p className="font-mono text-lg font-bold text-amber-950">
              {formatFcfa(learner.pendingCompletionFcfa)}
            </p>
          </div>

          <div>
            <label
              htmlFor="completion-payment-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Completion payment date
            </label>
            <AppDateInput
              id="completion-payment-date"
              value={paymentDate}
              onChange={(iso) => setPaymentDate(iso)}
              required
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
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isPending ? "Recording..." : "Confirm completion"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
