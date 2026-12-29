"use client";

import * as React from "react";
import { Banknote, CheckCircle2, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  markTeacherPayoutPaidAction,
  recordTeacherPayoutAction,
} from "@/app/(staff)/finance/operations/actions";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  FinanceOperationEntry,
  PayrollTeacherSummary,
} from "@/lib/data/types";
import {
  FINANCE_PAYMENT_METHODS,
  computePayoutTransactionFees,
} from "@/lib/domain/finance-ops";
import type { ActionTaskType } from "@/lib/domain/operations";
import { formatFcfa } from "@/lib/domain/payment-methods";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

const NO_PAYMENT_METHOD = "__none__";

export interface RecordTeacherPayoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacher: PayrollTeacherSummary;
  payoutPeriod: string;
  basePayoutFcfa: number;
  defaultNote: string;
  ratesToSave: Array<{ taskType: ActionTaskType; rateFcfa: number }>;
  pendingEntry?: FinanceOperationEntry | null;
}

export function RecordTeacherPayoutDialog({
  open,
  onOpenChange,
  teacher,
  payoutPeriod,
  basePayoutFcfa,
  defaultNote,
  ratesToSave,
  pendingEntry,
}: RecordTeacherPayoutDialogProps) {
  const router = useRouter();
  const isMarkingPending = Boolean(pendingEntry);
  const effectiveBase =
    pendingEntry != null
      ? (pendingEntry.basePayoutFcfa ?? pendingEntry.amountFcfa)
      : basePayoutFcfa;
  const effectivePeriod = pendingEntry?.payoutPeriod || payoutPeriod;

  const [totalPaidOut, setTotalPaidOut] = React.useState<string>("");
  const [entryDate, setEntryDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [paymentMethod, setPaymentMethod] = React.useState<string>(
    NO_PAYMENT_METHOD
  );
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open
    ? `${pendingEntry?.id ?? "new"}:${teacher.id}:${effectivePeriod}:${effectiveBase}`
    : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (dialogKey !== prevKey) {
    setPrevKey(dialogKey);
    if (open) {
      setTotalPaidOut(effectiveBase > 0 ? String(effectiveBase) : "");
      setEntryDate(getTodayIsoInParis());
      const preferredMethod =
        pendingEntry?.paymentMethod || teacher.paymentMethods[0]?.method || "";
      setPaymentMethod(
        preferredMethod &&
          (FINANCE_PAYMENT_METHODS as readonly string[]).includes(
            preferredMethod
          )
          ? preferredMethod
          : NO_PAYMENT_METHOD
      );
      setNote(pendingEntry?.note || defaultNote);
      setError(null);
    }
  }

  const parsedTotal = Number.parseInt(totalPaidOut, 10);
  const safeTotal = Number.isFinite(parsedTotal) ? parsedTotal : 0;
  const computedFees = computePayoutTransactionFees(effectiveBase, safeTotal);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setError("Total paid out must be at least 1 FCFA.");
      return;
    }
    if (parsedTotal < effectiveBase) {
      setError(
        `Total paid out cannot be less than Base payout (${formatFcfa(effectiveBase)}).`
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      setError("Please select a valid payment date.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const methodValue =
        paymentMethod === NO_PAYMENT_METHOD ? "" : paymentMethod;
      const res =
        isMarkingPending && pendingEntry
          ? await markTeacherPayoutPaidAction({
              id: pendingEntry.id,
              basePayoutFcfa: effectiveBase,
              totalPaidOutFcfa: parsedTotal,
              entryDate,
              paymentMethod: methodValue,
              note: note.trim(),
            })
          : await recordTeacherPayoutAction({
              teacherId: teacher.id,
              teacherName: teacher.fullName,
              payoutPeriod: effectivePeriod,
              entryDate,
              basePayoutFcfa: effectiveBase,
              totalPaidOutFcfa: parsedTotal,
              payoutStatus: "paid",
              paymentMethod: methodValue,
              note: note.trim(),
              rates: ratesToSave,
            });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        isMarkingPending
          ? `Marked payout as Paid for ${teacher.fullName}`
          : `Teacher payout recorded for ${teacher.fullName}`
      );
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-brand" aria-hidden="true" />
            {isMarkingPending ? "Mark Payout as Paid" : "Record Teacher Payout"}
          </DialogTitle>
          <DialogDescription>
            {isMarkingPending ? "Confirm payment to " : "Log payout to "}
            <span className="font-medium text-slate-900">
              {teacher.fullName}
            </span>{" "}
            ({effectivePeriod}). Enter the exact total sent including any
            transfer fees — fees are computed automatically by subtraction.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {teacher.paymentMethods.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                Saved Payout Numbers
              </p>
              <div className="flex flex-wrap gap-1.5">
                {teacher.paymentMethods.map((pm, idx) => {
                  const isSelected = paymentMethod === pm.method;
                  return (
                    <button
                      key={`${pm.method}-${pm.phoneNumber}-${idx}`}
                      type="button"
                      onClick={() => setPaymentMethod(pm.method)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors",
                        isSelected
                          ? "border-brand bg-brand-soft font-medium text-brand"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      )}
                    >
                      <span className="font-semibold">{pm.method}</span>
                      {pm.phoneNumber ? (
                        <span className="font-mono text-[11px] text-slate-500">
                          {pm.phoneNumber}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Base payout (calculated)
              </p>
              <p className="mt-0.5 font-mono text-base font-bold text-slate-900">
                {formatFcfa(effectiveBase)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium text-slate-500">
                Transaction fees (auto)
              </p>
              <p className="mt-0.5 font-mono text-base font-bold text-amber-700">
                {formatFcfa(computedFees)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payout-total-paid"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Total paid out (FCFA) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="payout-total-paid"
                type="number"
                min={Math.max(1, effectiveBase)}
                max={500000000}
                step={1}
                value={totalPaidOut}
                onChange={(e) => setTotalPaidOut(e.target.value)}
                placeholder="e.g. 104500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="payout-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Payment date <span className="text-rose-500">*</span>
              </label>
              <AppDateInput
                id="payout-date"
                value={entryDate}
                onChange={setEntryDate}
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="payout-method"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Payment method
            </label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger id="payout-method">
                <SelectValue placeholder="Select method" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PAYMENT_METHOD}>Not specified</SelectItem>
                {FINANCE_PAYMENT_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {method}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="payout-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Note
            </label>
            <Input
              id="payout-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Payroll Dec 2026 — Live Sessions & Calls"
            />
          </div>

          {error ? (
            <p
              className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isPending
                ? "Saving..."
                : isMarkingPending
                  ? "Confirm Paid"
                  : "Record Payout"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
