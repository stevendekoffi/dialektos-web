"use client";

import * as React from "react";
import { addDays, formatISO, parseISO } from "date-fns";
import { Calendar, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { renewLearnerSubscriptionAction } from "@/app/(staff)/learners/actions";
import { Button } from "@/components/ui/button";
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
import type { LearnerOverview, Plan } from "@/lib/data/types";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

const DURATION_PRESETS = [30, 90, 180] as const;

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export interface RenewSubscriptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: LearnerOverview | null;
  plans: Plan[];
}

export function RenewSubscriptionDialog({
  open,
  onOpenChange,
  learner,
  plans,
}: RenewSubscriptionDialogProps) {
  const [planId, setPlanId] = React.useState<string>("");
  const [startDate, setStartDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [preset, setPreset] = React.useState<number | "custom">(30);
  const [customDays, setCustomDays] = React.useState<string>("30");
  const [paymentMode, setPaymentMode] = React.useState<"full" | "installment">(
    "full"
  );
  const [paidAmount, setPaidAmount] = React.useState<string>("");
  const [dueMode, setDueMode] = React.useState<"30d" | "custom">("30d");
  const [secondDueDate, setSecondDueDate] = React.useState<string>("");
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open && learner ? `${learner.id}:${plans.length}` : "closed";
  const [prevDialogKey, setPrevDialogKey] = React.useState<string>("closed");

  if (dialogKey !== prevDialogKey) {
    setPrevDialogKey(dialogKey);
    if (open && learner) {
      const initialPlanId = learner.planId || plans[0]?.id || "";
      const initialPlan = plans.find((p) => p.id === initialPlanId);
      const initialDays = initialPlan?.billingPeriodDays ?? 30;
      const today = getTodayIsoInParis();
      setPlanId(initialPlanId);
      setStartDate(today);
      if (DURATION_PRESETS.includes(initialDays as 30 | 90 | 180)) {
        setPreset(initialDays);
      } else {
        setPreset("custom");
      }
      setCustomDays(String(initialDays));
      setPaymentMode("full");
      setPaidAmount(String(initialPlan?.priceAmount ?? 0));
      setDueMode("30d");
      setSecondDueDate(
        formatISO(addDays(parseISO(today), 30), { representation: "date" })
      );
      setNote("");
      setError(null);
    }
  }

  if (!learner) return null;

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];
  const planPrice = selectedPlan?.priceAmount ?? 0;
  const parsedPaid = Number.parseInt(paidAmount, 10);
  const validPaid = Number.isFinite(parsedPaid) ? Math.max(0, parsedPaid) : 0;
  const remainingBalance = Math.max(0, planPrice - validPaid);

  const parsedDays =
    preset === "custom" ? Number.parseInt(customDays, 10) : preset;
  const validDays =
    Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 730
      ? parsedDays
      : null;

  const todayStr = getTodayIsoInParis();
  const baseDate =
    startDate && startDate !== todayStr
      ? startDate
      : learner.renewalDate >= startDate
        ? learner.renewalDate
        : startDate;
  const previewDate =
    validDays && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)
      ? formatISO(addDays(new Date(`${baseDate}T00:00:00Z`), validDays), {
          representation: "date",
        })
      : "—";

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const chosen = plans.find((p) => p.id === nextPlanId);
    if (chosen) {
      const days = chosen.billingPeriodDays;
      setPreset(
        DURATION_PRESETS.includes(days as 30 | 90 | 180) ? days : "custom"
      );
      setCustomDays(String(days));
      setPaidAmount(
        paymentMode === "installment"
          ? String(Math.round(chosen.priceAmount / 2))
          : String(chosen.priceAmount)
      );
    }
  };

  const handleSelectPreset = (value: number | "custom") => {
    setError(null);
    setPreset(value);
    if (value !== "custom") {
      setCustomDays(String(value));
    }
  };

  const handlePaymentModeChange = (mode: "full" | "installment") => {
    setError(null);
    setPaymentMode(mode);
    if (mode === "installment") {
      setPaidAmount(String(Math.round(planPrice / 2)));
      const base = startDate || todayStr;
      setDueMode("30d");
      setSecondDueDate(
        formatISO(addDays(parseISO(base), 30), { representation: "date" })
      );
    } else {
      setPaidAmount(String(planPrice));
    }
  };

  const handleDueModeChange = (mode: "30d" | "custom") => {
    setDueMode(mode);
    if (mode === "30d") {
      const base = startDate || todayStr;
      setSecondDueDate(
        formatISO(addDays(parseISO(base), 30), { representation: "date" })
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validDays) {
      setError("Please enter a valid number of days between 1 and 730.");
      return;
    }
    if (
      paymentMode === "installment" &&
      (validPaid <= 0 || validPaid >= planPrice)
    ) {
      setError(
        `For 2 installments, initial payment must be between 1 and ${formatFcfa(planPrice - 1)}.`
      );
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await renewLearnerSubscriptionAction({
        id: learner.id,
        planId,
        startDate,
        days: validDays,
        paymentMode,
        paidAmountFcfa: paymentMode === "installment" ? validPaid : planPrice,
        secondPaymentDueDate:
          paymentMode === "installment" ? secondDueDate : null,
        note,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success(
        `Renewed ${learner.fullName} (${result.data.planName}) for ${validDays} days — next renewal ${result.data.renewalDate}`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Renew subscription</DialogTitle>
          <DialogDescription>
            Extend subscription for{" "}
            <span className="font-medium text-slate-700">
              {learner.fullName}
            </span>{" "}
            ({learner.email}).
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
              htmlFor="renew-plan-select"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Subscription plan
            </label>
            <Select value={planId} onValueChange={handlePlanChange}>
              <SelectTrigger id="renew-plan-select">
                <SelectValue placeholder="Select a plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.id}>
                    {plan.name} ({plan.sessionsPerMonth} calls/mo —{" "}
                    {formatFcfa(plan.priceAmount)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="renew-start-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Payment / Start date
            </label>
            <Input
              id="renew-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">
              Duration (days)
            </span>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_PRESETS.map((days) => {
                const isSelected = preset === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => handleSelectPreset(days)}
                    className={cn(
                      "h-9 rounded-lg border text-xs font-medium transition-colors",
                      isSelected
                        ? "border-brand bg-brand text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    {days} days
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleSelectPreset("custom")}
                className={cn(
                  "h-9 rounded-lg border text-xs font-medium transition-colors",
                  preset === "custom"
                    ? "border-brand bg-brand text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                Custom
              </button>
            </div>

            {preset === "custom" ? (
              <div className="mt-2.5">
                <label
                  htmlFor="renew-custom-days"
                  className="mb-1 block text-xs text-slate-500"
                >
                  Enter custom duration in days (1–730)
                </label>
                <Input
                  id="renew-custom-days"
                  type="number"
                  min={1}
                  max={730}
                  step={1}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  placeholder="e.g. 45"
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Payment schedule
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePaymentModeChange("full")}
                  className={cn(
                    "h-8 rounded-lg border text-xs font-medium transition-colors",
                    paymentMode === "full"
                      ? "border-brand bg-brand text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  Full ({formatFcfa(planPrice)})
                </button>
                <button
                  type="button"
                  onClick={() => handlePaymentModeChange("installment")}
                  className={cn(
                    "h-8 rounded-lg border text-xs font-medium transition-colors",
                    paymentMode === "installment"
                      ? "border-brand bg-brand text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  2 installments
                </button>
              </div>
            </div>

            {paymentMode === "installment" ? (
              <div className="space-y-2.5 border-t border-slate-200 pt-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="renew-paid-amount"
                      className="mb-1 block text-xs text-slate-600"
                    >
                      Paid now (FCFA)
                    </label>
                    <Input
                      id="renew-paid-amount"
                      type="number"
                      min={1}
                      max={Math.max(1, planPrice - 1)}
                      step={500}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                    />
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5">
                    <p className="text-[11px] font-medium text-amber-800">
                      Remaining due
                    </p>
                    <p className="font-mono text-xs font-bold text-amber-950">
                      {formatFcfa(remainingBalance)}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-xs text-slate-600">
                    Second payment due
                  </span>
                  <div className="mb-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDueModeChange("30d")}
                      className={cn(
                        "h-7 rounded-md border text-[11px] font-medium",
                        dueMode === "30d"
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700"
                      )}
                    >
                      After 30 days
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDueModeChange("custom")}
                      className={cn(
                        "h-7 rounded-md border text-[11px] font-medium",
                        dueMode === "custom"
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700"
                      )}
                    >
                      Custom date
                    </button>
                  </div>
                  <Input
                    aria-label="Second payment due date"
                    type="date"
                    readOnly={dueMode === "30d"}
                    value={secondDueDate}
                    onChange={(e) => setSecondDueDate(e.target.value)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar
                className="h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <span>
                Current: <span className="font-mono">{learner.renewalDate}</span>
              </span>
            </div>
            <div className="font-medium text-slate-900">
              New: <span className="font-mono text-brand">{previewDate}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="renew-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Renewal note (optional)
            </label>
            <Input
              id="renew-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. PO #2026-Q4 approved by L&D sponsor"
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
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {isPending ? "Renewing..." : "Confirm renewal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
