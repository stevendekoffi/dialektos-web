"use client";

import * as React from "react";
import { Calendar, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { renewLearnerSubscriptionAction } from "@/app/(staff)/learners/actions";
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
import type { LearnerOverview, Plan } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import {
  computeDiscountBreakdown,
  getDefaultFirstInstallmentFcfa,
  type DiscountType,
} from "@/lib/domain/payment-methods";
import {
  addDaysToIso,
  formatAppDate,
  getDefaultInstallmentDelayDays,
  getTodayIsoInParis,
} from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

const DURATION_PRESETS = [30, 90, 365] as const;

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
  const [englishLevel, setEnglishLevel] = React.useState<CefrLevel>("B1");
  const [startDate, setStartDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [preset, setPreset] = React.useState<number | "custom">(30);
  const [customDays, setCustomDays] = React.useState<string>("30");
  const [discountType, setDiscountType] = React.useState<DiscountType>("none");
  const [discountValue, setDiscountValue] = React.useState<string>("0");
  const [paymentMode, setPaymentMode] = React.useState<"full" | "installment">(
    "full"
  );
  const [paidAmount, setPaidAmount] = React.useState<string>("");
  const [dueMode, setDueMode] = React.useState<"plan" | "30d" | "custom">(
    "plan"
  );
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
      setEnglishLevel(learner.englishLevel);
      setStartDate(today);
      if (DURATION_PRESETS.includes(initialDays as 30 | 90 | 365)) {
        setPreset(initialDays);
      } else {
        setPreset("custom");
      }
      setCustomDays(String(initialDays));
      setDiscountType("none");
      setDiscountValue("0");
      setPaymentMode("full");
      setPaidAmount(String(initialPlan?.priceAmount ?? 0));
      setDueMode("plan");
      setSecondDueDate(
        addDaysToIso(today, getDefaultInstallmentDelayDays(initialDays))
      );
      setNote("");
      setError(null);
    }
  }

  if (!learner) return null;

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];
  const planPrice = selectedPlan?.priceAmount ?? 0;
  const parsedDiscount = Number.parseFloat(discountValue) || 0;
  const { discountFcfa, netPriceFcfa } = computeDiscountBreakdown(
    planPrice,
    discountType,
    parsedDiscount
  );
  const parsedPaid = Number.parseInt(paidAmount, 10);
  const validPaid = Number.isFinite(parsedPaid) ? Math.max(0, parsedPaid) : 0;
  const remainingBalance = Math.max(0, netPriceFcfa - validPaid);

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
      ? addDaysToIso(baseDate, validDays)
      : "—";

  const activeDurationDays = validDays ?? selectedPlan?.billingPeriodDays ?? 30;
  const halfDurationDays = getDefaultInstallmentDelayDays(activeDurationDays);

  const computeDueDate = (
    baseStart: string,
    mode: "plan" | "30d" | "custom",
    durationDays: number
  ) =>
    addDaysToIso(
      baseStart || todayStr,
      mode === "30d" ? 30 : getDefaultInstallmentDelayDays(durationDays)
    );

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const chosen = plans.find((p) => p.id === nextPlanId);
    if (chosen) {
      const days = chosen.billingPeriodDays;
      setPreset(
        DURATION_PRESETS.includes(days as 30 | 90 | 365) ? days : "custom"
      );
      setCustomDays(String(days));
      const { netPriceFcfa: nextNet } = computeDiscountBreakdown(
        chosen.priceAmount,
        discountType,
        parsedDiscount
      );
      setPaidAmount(
        paymentMode === "installment"
          ? String(
              getDefaultFirstInstallmentFcfa({
                ...chosen,
                priceAmount: nextNet,
              })
            )
          : String(nextNet)
      );
      if (dueMode !== "custom") {
        setSecondDueDate(computeDueDate(startDate, dueMode, days));
      }
    }
  };

  const handleStartDateChange = (nextStartDate: string) => {
    setStartDate(nextStartDate);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(nextStartDate) &&
      dueMode !== "custom"
    ) {
      setSecondDueDate(
        computeDueDate(nextStartDate, dueMode, activeDurationDays)
      );
    }
  };

  const handleSelectPreset = (value: number | "custom") => {
    setError(null);
    setPreset(value);
    if (value !== "custom") {
      setCustomDays(String(value));
      if (dueMode !== "custom") {
        setSecondDueDate(computeDueDate(startDate, dueMode, value));
      }
    }
  };

  const handleCustomDaysChange = (val: string) => {
    setCustomDays(val);
    const num = Number.parseInt(val, 10);
    if (
      Number.isFinite(num) &&
      num >= 1 &&
      num <= 730 &&
      dueMode !== "custom"
    ) {
      setSecondDueDate(computeDueDate(startDate, dueMode, num));
    }
  };

  const syncInstallmentWithDiscount = (
    nextDiscountType: DiscountType,
    nextDiscountValue: number
  ) => {
    const { netPriceFcfa: nextNet } = computeDiscountBreakdown(
      planPrice,
      nextDiscountType,
      nextDiscountValue
    );
    if (paymentMode === "installment") {
      if (nextNet <= 1) {
        setPaymentMode("full");
        setPaidAmount(String(nextNet));
      } else {
        setPaidAmount(
          String(
            getDefaultFirstInstallmentFcfa(
              selectedPlan
                ? { ...selectedPlan, priceAmount: nextNet }
                : undefined
            )
          )
        );
      }
    } else {
      setPaidAmount(String(nextNet));
    }
  };

  const handlePaymentModeChange = (mode: "full" | "installment") => {
    setError(null);
    setPaymentMode(mode);
    if (mode === "installment") {
      setPaidAmount(
        String(
          getDefaultFirstInstallmentFcfa(
            selectedPlan
              ? { ...selectedPlan, priceAmount: netPriceFcfa }
              : undefined
          )
        )
      );
      setDueMode("plan");
      setSecondDueDate(computeDueDate(startDate, "plan", activeDurationDays));
    } else {
      setPaidAmount(String(netPriceFcfa));
    }
  };

  const handleDueModeChange = (mode: "plan" | "30d" | "custom") => {
    setDueMode(mode);
    if (mode !== "custom") {
      setSecondDueDate(computeDueDate(startDate, mode, activeDurationDays));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validDays) {
      setError("Please enter a valid number of days between 1 and 730.");
      return;
    }
    if (discountType === "percent" && parsedDiscount > 100) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }
    if (
      paymentMode === "installment" &&
      netPriceFcfa > 0 &&
      (validPaid <= 0 || validPaid >= netPriceFcfa)
    ) {
      setError(
        `For 2 installments, initial payment must be between 1 and ${formatFcfa(netPriceFcfa - 1)}.`
      );
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await renewLearnerSubscriptionAction({
        id: learner.id,
        planId,
        englishLevel,
        startDate,
        days: validDays,
        paymentMode,
        paidAmountFcfa:
          paymentMode === "installment" ? validPaid : netPriceFcfa,
        secondPaymentDueDate:
          paymentMode === "installment" ? secondDueDate : null,
        discountType,
        discountValue: parsedDiscount,
        note,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success(
        `Renewed ${learner.fullName} (${result.data.planName}) for ${validDays} days — next payment ${formatAppDate(result.data.nextPaymentDate)}`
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                htmlFor="renew-level-select"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                CEFR level (progress)
              </label>
              <Select
                value={englishLevel}
                onValueChange={(val) => setEnglishLevel(val as CefrLevel)}
              >
                <SelectTrigger id="renew-level-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CEFR_LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {formatCefrLabel(lvl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label
              htmlFor="renew-start-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Payment / Start date
            </label>
            <AppDateInput
              id="renew-start-date"
              value={startDate}
              onChange={handleStartDateChange}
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
                  onChange={(e) => handleCustomDaysChange(e.target.value)}
                  placeholder="e.g. 45"
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="space-y-2 border-b border-slate-200 pb-3">
              <span className="block text-xs font-medium text-slate-700">
                Discount (optional)
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "none", label: "No discount" },
                    { key: "fixed", label: "Fixed (FCFA)" },
                    { key: "percent", label: "Percentage (%)" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setDiscountType(opt.key);
                      const nextVal = opt.key === "none" ? 0 : parsedDiscount;
                      if (opt.key === "none") setDiscountValue("0");
                      syncInstallmentWithDiscount(opt.key, nextVal);
                    }}
                    className={cn(
                      "h-8 rounded-lg border px-2 text-xs font-medium transition-colors",
                      discountType === opt.key
                        ? "border-brand bg-brand text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {discountType === "fixed" || discountType === "percent" ? (
                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="renew-discount-value"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      {discountType === "fixed"
                        ? "Reduction amount (FCFA)"
                        : "Reduction percentage (%)"}
                    </label>
                    <Input
                      id="renew-discount-value"
                      type="number"
                      min={0}
                      max={discountType === "percent" ? 100 : planPrice}
                      step={1}
                      value={discountValue}
                      onChange={(e) => {
                        setDiscountValue(e.target.value);
                        const num = Number.parseFloat(e.target.value) || 0;
                        syncInstallmentWithDiscount(discountType, num);
                      }}
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                      <p className="text-[11px] text-emerald-800">
                        Net payable (
                        {discountFcfa > 0 ? `-${formatFcfa(discountFcfa)}` : "0 FCFA"}
                        )
                      </p>
                      <p className="font-mono font-bold text-emerald-950">
                        {formatFcfa(netPriceFcfa)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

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
                  Full ({formatFcfa(netPriceFcfa)})
                </button>
                <button
                  type="button"
                  disabled={netPriceFcfa <= 1}
                  onClick={() => handlePaymentModeChange("installment")}
                  className={cn(
                    "h-8 rounded-lg border text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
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
                      max={Math.max(1, netPriceFcfa - 1)}
                      step={1}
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
                  <div
                    className={cn(
                      "mb-1.5 grid gap-2",
                      halfDurationDays !== 30 ? "grid-cols-3" : "grid-cols-2"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleDueModeChange("plan")}
                      className={cn(
                        "h-7 rounded-md border px-1.5 text-[11px] font-medium",
                        dueMode === "plan"
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700"
                      )}
                    >
                      Mid-plan ({halfDurationDays}d)
                    </button>
                    {halfDurationDays !== 30 ? (
                      <button
                        type="button"
                        onClick={() => handleDueModeChange("30d")}
                        className={cn(
                          "h-7 rounded-md border px-1.5 text-[11px] font-medium",
                          dueMode === "30d"
                            ? "border-brand bg-brand text-white"
                            : "border-slate-200 bg-white text-slate-700"
                        )}
                      >
                        After 30d
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleDueModeChange("custom")}
                      className={cn(
                        "h-7 rounded-md border px-1.5 text-[11px] font-medium",
                        dueMode === "custom"
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700"
                      )}
                    >
                      Custom date
                    </button>
                  </div>
                  <AppDateInput
                    aria-label="Second payment due date"
                    readOnly={dueMode !== "custom"}
                    value={secondDueDate}
                    onChange={(iso) => setSecondDueDate(iso)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-600">
                <Calendar
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <span>
                  Current renewal:{" "}
                  <span className="font-mono">
                    {formatAppDate(learner.renewalDate)}
                  </span>
                </span>
              </div>
              <div className="font-medium text-slate-900">
                New renewal:{" "}
                <span className="font-mono text-brand">
                  {previewDate === "—" ? "—" : formatAppDate(previewDate)}
                </span>
              </div>
            </div>
            {paymentMode === "installment" ? (
              <div className="flex items-center justify-between border-t border-slate-200/80 pt-1.5 text-[11px] text-amber-800">
                <span>Next payment (2nd installment due):</span>
                <span className="font-mono font-semibold">
                  {formatAppDate(secondDueDate)}
                </span>
              </div>
            ) : null}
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
