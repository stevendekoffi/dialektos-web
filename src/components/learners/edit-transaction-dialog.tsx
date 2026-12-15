"use client";

import * as React from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { updateSubscriptionAction } from "@/app/(staff)/learners/actions";
import { Badge } from "@/components/ui/badge";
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
import type { Plan, SubscriptionKind } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import {
  computeDiscountBreakdown,
  type DiscountType,
} from "@/lib/domain/payment-methods";
import { cn } from "@/lib/utils";

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export interface EditableTransaction {
  subscriptionId: string;
  learnerId: string;
  learnerName: string;
  planId: string;
  cefrLevel?: CefrLevel | null;
  kind: SubscriptionKind;
  startDate: string;
  renewalDate: string;
  paidAmountFcfa: number;
  remainingAmountFcfa: number;
  secondPaymentDueDate: string | null;
  discountType?: DiscountType;
  discountValue?: number;
  note?: string;
}

export interface EditTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: EditableTransaction | null;
  plans: Plan[];
}

export function EditTransactionDialog({
  open,
  onOpenChange,
  transaction,
  plans,
}: EditTransactionDialogProps) {
  const [planId, setPlanId] = React.useState("");
  const [cefrLevel, setCefrLevel] = React.useState<string>("none");
  const [startDate, setStartDate] = React.useState("");
  const [renewalDate, setRenewalDate] = React.useState("");
  const [paidAmount, setPaidAmount] = React.useState("0");
  const [remainingAmount, setRemainingAmount] = React.useState("0");
  const [secondDueDate, setSecondDueDate] = React.useState("");
  const [discountType, setDiscountType] = React.useState<DiscountType>("none");
  const [discountValue, setDiscountValue] = React.useState("0");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey =
    open && transaction ? transaction.subscriptionId : "closed";
  const [prevDialogKey, setPrevDialogKey] = React.useState("closed");

  if (dialogKey !== prevDialogKey) {
    setPrevDialogKey(dialogKey);
    if (open && transaction) {
      setPlanId(transaction.planId || plans[0]?.id || "");
      setCefrLevel(transaction.cefrLevel ?? "none");
      setStartDate(transaction.startDate);
      setRenewalDate(transaction.renewalDate);
      setPaidAmount(String(transaction.paidAmountFcfa));
      setRemainingAmount(String(transaction.remainingAmountFcfa));
      setSecondDueDate(transaction.secondPaymentDueDate ?? "");
      setDiscountType(transaction.discountType ?? "none");
      setDiscountValue(String(transaction.discountValue ?? 0));
      setNote(transaction.note ?? "");
      setError(null);
    }
  }

  if (!transaction) return null;

  const isCompletion = transaction.kind === "completion";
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
  const parsedRemaining = Number.parseInt(remainingAmount, 10);
  const validRemaining = Number.isFinite(parsedRemaining)
    ? Math.max(0, parsedRemaining)
    : 0;

  const kindLabel =
    transaction.kind === "completion"
      ? "2nd Installment"
      : transaction.kind === "renewal"
        ? "Renewal"
        : "Enrollment";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setError("Please enter a valid payment date.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(renewalDate)) {
      setError("Please enter a valid renewal date.");
      return;
    }
    if (discountType === "percent" && parsedDiscount > 100) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const nextCefrLevel =
        cefrLevel === "none"
          ? transaction.cefrLevel
            ? null
            : undefined
          : (cefrLevel as CefrLevel);

      const result = await updateSubscriptionAction({
        subscriptionId: transaction.subscriptionId,
        learnerId: transaction.learnerId,
        planId,
        cefrLevel: nextCefrLevel,
        startDate,
        renewalDate,
        paidAmountFcfa: validPaid,
        remainingAmountFcfa: isCompletion ? 0 : validRemaining,
        secondPaymentDueDate:
          !isCompletion && validRemaining > 0 && secondDueDate
            ? secondDueDate
            : null,
        discountType: isCompletion ? "none" : discountType,
        discountValue: isCompletion ? 0 : parsedDiscount,
        note,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success(
        `Updated ${kindLabel.toLowerCase()} record for ${transaction.learnerName}`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Edit transaction</DialogTitle>
            <Badge
              variant={
                transaction.kind === "completion"
                  ? "warning"
                  : transaction.kind === "renewal"
                    ? "success"
                    : "neutral"
              }
            >
              {kindLabel}
            </Badge>
          </div>
          <DialogDescription>
            Correct dates, plan, discount, or amounts recorded for{" "}
            <span className="font-medium text-slate-700">
              {transaction.learnerName}
            </span>
            .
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
                htmlFor="tx-plan-select"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Subscription plan
              </label>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger id="tx-plan-select">
                  <SelectValue placeholder="Select plan" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name} ({formatFcfa(plan.priceAmount)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label
                htmlFor="tx-cefr-select"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                CEFR level
              </label>
              <Select value={cefrLevel} onValueChange={setCefrLevel}>
                <SelectTrigger id="tx-cefr-select">
                  <SelectValue placeholder="Not set" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not specified</SelectItem>
                  {CEFR_LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {formatCefrLabel(lvl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tx-start-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Payment / Start date
              </label>
              <AppDateInput
                id="tx-start-date"
                value={startDate}
                onChange={setStartDate}
                required
              />
            </div>

            <div>
              <label
                htmlFor="tx-renewal-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Renewal date
              </label>
              <AppDateInput
                id="tx-renewal-date"
                value={renewalDate}
                onChange={setRenewalDate}
                required
              />
            </div>
          </div>

          {!isCompletion ? (
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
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
                      if (opt.key === "none") setDiscountValue("0");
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
                      htmlFor="tx-discount-value"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      {discountType === "fixed"
                        ? "Reduction amount (FCFA)"
                        : "Reduction percentage (%)"}
                    </label>
                    <Input
                      id="tx-discount-value"
                      type="number"
                      min={0}
                      max={discountType === "percent" ? 100 : planPrice}
                      step={1}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                      <p className="text-[11px] text-emerald-800">
                        Net price (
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
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tx-paid-amount"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Amount paid (FCFA)
              </label>
              <Input
                id="tx-paid-amount"
                type="number"
                min={0}
                max={50000000}
                step={1}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                required
              />
            </div>

            {!isCompletion ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="tx-remaining-amount"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Remaining due (FCFA)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setRemainingAmount(
                        String(Math.max(0, netPriceFcfa - validPaid))
                      )
                    }
                    className="text-[11px] font-medium text-brand hover:underline"
                  >
                    Auto-calc
                  </button>
                </div>
                <Input
                  id="tx-remaining-amount"
                  type="number"
                  min={0}
                  max={50000000}
                  step={1}
                  value={remainingAmount}
                  onChange={(e) => setRemainingAmount(e.target.value)}
                />
              </div>
            ) : null}
          </div>

          {!isCompletion && validRemaining > 0 ? (
            <div>
              <label
                htmlFor="tx-second-due"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                2nd installment due date
              </label>
              <AppDateInput
                id="tx-second-due"
                value={secondDueDate}
                onChange={setSecondDueDate}
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="tx-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Note (optional)
            </label>
            <Input
              id="tx-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reason for adjustment or reference..."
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
              {isPending ? (
                "Saving..."
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save changes
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
