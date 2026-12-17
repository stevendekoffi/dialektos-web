"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createFinanceOperationAction,
  deleteFinanceOperationAction,
  updateFinanceOperationAction,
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
import type { FinanceOperationEntry } from "@/lib/data/types";
import {
  FINANCE_CUSTOM_OPTION,
  FINANCE_PAYMENT_METHODS,
  getPresetsForFlow,
  type FinanceOperationFlow,
} from "@/lib/domain/finance-ops";
import { getTodayIsoInParis } from "@/lib/domain/renewal";

const NO_PAYMENT_METHOD = "__none__";

export interface FinanceOperationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFlow: FinanceOperationFlow;
  entry?: FinanceOperationEntry | null;
}

export function FinanceOperationDialog({
  open,
  onOpenChange,
  initialFlow,
  entry,
}: FinanceOperationDialogProps) {
  const isEditing = Boolean(entry);
  const flow: FinanceOperationFlow = entry?.flow ?? initialFlow;
  const presets = getPresetsForFlow(flow);

  const [selectedCategory, setSelectedCategory] = React.useState<string>(
    presets[0] ?? FINANCE_CUSTOM_OPTION
  );
  const [customCategory, setCustomCategory] = React.useState<string>("");
  const [amount, setAmount] = React.useState<string>("");
  const [entryDate, setEntryDate] = React.useState<string>(() =>
    getTodayIsoInParis()
  );
  const [counterparty, setCounterparty] = React.useState<string>("");
  const [paymentMethod, setPaymentMethod] = React.useState<string>(
    NO_PAYMENT_METHOD
  );
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open ? (entry?.id ?? `new:${initialFlow}`) : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (dialogKey !== prevKey) {
    setPrevKey(dialogKey);
    if (open) {
      const targetFlow: FinanceOperationFlow = entry?.flow ?? initialFlow;
      const targetPresets = getPresetsForFlow(targetFlow);
      if (entry) {
        const isPreset = targetPresets.includes(entry.category);
        setSelectedCategory(
          isPreset ? entry.category : FINANCE_CUSTOM_OPTION
        );
        setCustomCategory(isPreset ? "" : entry.category);
        setAmount(String(entry.amountFcfa));
        setEntryDate(entry.entryDate);
        setCounterparty(entry.counterparty);
        setPaymentMethod(
          entry.paymentMethod ? entry.paymentMethod : NO_PAYMENT_METHOD
        );
        setNote(entry.note);
      } else {
        setSelectedCategory(targetPresets[0] ?? FINANCE_CUSTOM_OPTION);
        setCustomCategory("");
        setAmount("");
        setEntryDate(getTodayIsoInParis());
        setCounterparty("");
        setPaymentMethod(NO_PAYMENT_METHOD);
        setNote("");
      }
      setError(null);
    }
  }

  const isCustom = selectedCategory === FINANCE_CUSTOM_OPTION;
  const resolvedCategory = isCustom
    ? customCategory.trim()
    : selectedCategory;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedCategory) {
      setError(
        flow === "income"
          ? "Please enter an income type."
          : "Please enter an expense category."
      );
      return;
    }
    const parsedAmount = Number.parseInt(amount, 10);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be a positive whole number in FCFA.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      setError("Please select a valid date.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const payload = {
        flow,
        category: resolvedCategory,
        amountFcfa: parsedAmount,
        entryDate,
        counterparty: counterparty.trim(),
        paymentMethod:
          paymentMethod === NO_PAYMENT_METHOD ? "" : paymentMethod,
        note: note.trim(),
      };

      const res =
        isEditing && entry
          ? await updateFinanceOperationAction(entry.id, payload)
          : await createFinanceOperationAction(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(
        isEditing
          ? `${resolvedCategory} entry updated`
          : flow === "income"
            ? `Income recorded (${resolvedCategory})`
            : `Expense tracked (${resolvedCategory})`
      );
      onOpenChange(false);
    });
  };

  const handleDelete = () => {
    if (!entry) return;
    startTransition(async () => {
      const res = await deleteFinanceOperationAction(entry.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`${entry.category} entry removed`);
      onOpenChange(false);
    });
  };

  const isIncome = flow === "income";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isIncome ? (
              <ArrowDownLeft
                className="h-4 w-4 text-emerald-600"
                aria-hidden="true"
              />
            ) : (
              <ArrowUpRight
                className="h-4 w-4 text-rose-600"
                aria-hidden="true"
              />
            )}
            <span>
              {isEditing
                ? isIncome
                  ? "Edit Income Entry"
                  : "Edit Expense Entry"
                : isIncome
                  ? "Record Income"
                  : "Track Expense"}
            </span>
          </DialogTitle>
          <DialogDescription>
            {isIncome
              ? "Log non-subscription revenue (translation, interpretation, books, or custom)."
              : "Track operational expenses (rent, internet, utilities, office supplies, or custom)."}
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
              htmlFor="finop-category"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              {isIncome ? "Income type" : "Expense category"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger id="finop-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {presets.map((preset) => (
                  <SelectItem key={preset} value={preset}>
                    {preset}
                  </SelectItem>
                ))}
                <SelectItem value={FINANCE_CUSTOM_OPTION}>
                  {isIncome ? "Custom" : "Other / Custom"}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isCustom ? (
            <div>
              <label
                htmlFor="finop-custom-category"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                {isIncome ? "Custom income type" : "Custom expense category"}{" "}
                <span className="text-rose-500">*</span>
              </label>
              <Input
                id="finop-custom-category"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={
                  isIncome
                    ? "e.g. Corporate Workshop, Proofreading..."
                    : "e.g. Transport, Software subscription..."
                }
                autoFocus
                required
              />
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="finop-amount"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Amount (FCFA) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="finop-amount"
                type="number"
                min={1}
                max={500000000}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 50000"
                required
              />
            </div>

            <div>
              <label
                htmlFor="finop-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Date <span className="text-rose-500">*</span>
              </label>
              <AppDateInput
                id="finop-date"
                value={entryDate}
                onChange={setEntryDate}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="finop-counterparty"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                {isIncome ? "Client / Reference" : "Paid to / Vendor"}
              </label>
              <Input
                id="finop-counterparty"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={
                  isIncome
                    ? "e.g. Orange CI, Individual..."
                    : "e.g. CIE, MTN Fiber, Landlord..."
                }
              />
            </div>

            <div>
              <label
                htmlFor="finop-payment-method"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Payment method
              </label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger id="finop-payment-method">
                  <SelectValue placeholder="Select method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PAYMENT_METHOD}>
                    Not specified
                  </SelectItem>
                  {FINANCE_PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {method}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label
              htmlFor="finop-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Description / Note (optional)
            </label>
            <Input
              id="finop-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Invoice ref, details..."
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {isEditing ? (
              <Button
                type="button"
                variant="danger"
                onClick={handleDelete}
                disabled={isPending}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isPending}>
                <Save className="h-4 w-4" aria-hidden="true" />
                {isPending
                  ? "Saving..."
                  : isEditing
                    ? "Save changes"
                    : isIncome
                      ? "Record Income"
                      : "Track Expense"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
