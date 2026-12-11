"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, formatISO, parseISO } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import {
  createLearnerAction,
  updateLearnerAction,
} from "@/app/(staff)/learners/actions";
import { CountrySelect } from "@/components/learners/country-select";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LearnerOverview, Plan, Teacher } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { LEARNER_STATUSES, LEARNER_STATUS_LABELS } from "@/lib/domain/status";
import { cn } from "@/lib/utils";
import {
  learnerFormSchema,
  type LearnerFormValues,
} from "@/lib/validation/learner";

export interface LearnerFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner?: LearnerOverview | null;
  plans: Plan[];
  teachers: Teacher[];
}

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

function defaultRenewalDate(): string {
  const today = getTodayIsoInParis();
  return formatISO(addDays(new Date(`${today}T00:00:00Z`), 30), {
    representation: "date",
  });
}

export function LearnerFormDrawer({
  open,
  onOpenChange,
  learner,
  plans,
  teachers,
}: LearnerFormDrawerProps) {
  const isEditing = Boolean(learner);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [installmentDueMode, setInstallmentDueMode] = React.useState<
    "30d" | "custom"
  >("30d");
  const drawerKey = open ? (learner?.id ?? "new") : "closed";
  const [prevDrawerKey, setPrevDrawerKey] = React.useState("closed");

  if (drawerKey !== prevDrawerKey) {
    setPrevDrawerKey(drawerKey);
    if (open) {
      setServerError(null);
      setInstallmentDueMode("30d");
    }
  }

  const defaultValues = React.useMemo<LearnerFormValues>(() => {
    const firstPlan = plans[0];
    const enrolled = learner?.enrolledAt ?? getTodayIsoInParis();
    return {
      fullName: learner?.fullName ?? "",
      email: learner?.email ?? "",
      englishLevel: learner?.englishLevel ?? "B1",
      planId: learner?.planId ?? firstPlan?.id ?? "",
      countryCode: learner?.countryCode ?? "FR",
      status: learner?.status ?? "active",
      companyName: learner?.companyName ?? "",
      teacherId: learner?.teacherId ?? null,
      enrolledAt: enrolled,
      renewalDate: learner?.renewalDate ?? defaultRenewalDate(),
      paymentMode: "full",
      paidAmountFcfa: firstPlan?.priceAmount ?? 75000,
      secondPaymentDueDate: formatISO(addDays(parseISO(enrolled), 30), {
        representation: "date",
      }),
      notes: learner?.notes ?? "",
    };
  }, [learner, plans]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof learnerFormSchema>, unknown, LearnerFormValues>({
    resolver: zodResolver(learnerFormSchema),
    defaultValues,
  });

  React.useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, defaultValues, reset]);

  const [selectedPlanId, paymentMode, paidAmountFcfa, enrolledAt] = useWatch({
    control,
    name: ["planId", "paymentMode", "paidAmountFcfa", "enrolledAt"],
  });

  const selectedPlan =
    plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;
  const planPrice = selectedPlan?.priceAmount ?? 0;
  const numericPaid = Number.isFinite(Number(paidAmountFcfa))
    ? Math.max(0, Number(paidAmountFcfa))
    : 0;
  const remainingBalance = Math.max(0, planPrice - numericPaid);

  const handlePaymentModeChange = (mode: "full" | "installment") => {
    setValue("paymentMode", mode);
    if (mode === "installment") {
      const half = Math.round(planPrice / 2);
      setValue("paidAmountFcfa", half);
      const base = enrolledAt || getTodayIsoInParis();
      setInstallmentDueMode("30d");
      setValue(
        "secondPaymentDueDate",
        formatISO(addDays(parseISO(base), 30), { representation: "date" })
      );
    } else {
      setValue("paidAmountFcfa", planPrice);
    }
  };

  const handleDueModeChange = (mode: "30d" | "custom") => {
    setInstallmentDueMode(mode);
    if (mode === "30d") {
      const base = enrolledAt || getTodayIsoInParis();
      setValue(
        "secondPaymentDueDate",
        formatISO(addDays(parseISO(base), 30), { representation: "date" })
      );
    }
  };

  const onSubmit = async (values: LearnerFormValues) => {
    setServerError(null);
    if (
      !isEditing &&
      values.paymentMode === "installment" &&
      (values.paidAmountFcfa === undefined ||
        values.paidAmountFcfa <= 0 ||
        values.paidAmountFcfa >= planPrice)
    ) {
      setServerError(
        `For 2 installments, initial payment must be between 1 and ${formatFcfa(planPrice - 1)}.`
      );
      return;
    }

    const result =
      isEditing && learner
        ? await updateLearnerAction(learner.id, values)
        : await createLearnerAction(values);

    if (!result.ok) {
      setServerError(result.error);
      return;
    }

    toast.success(
      isEditing
        ? `${result.data.fullName} updated`
        : `${result.data.fullName} added to directory`
    );
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>
            {isEditing ? "Edit learner" : "Add learner"}
          </DrawerTitle>
          <DrawerDescription>
            {isEditing
              ? "Update learner profile, CEFR level, subscription plan, or renewal date."
              : "Enroll a new corporate English learner and choose full or 2-installment payment."}
          </DrawerDescription>
        </DrawerHeader>

        <form
          id="learner-drawer-form"
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DrawerBody className="space-y-4">
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {serverError}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="learner-full-name"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Full name <span className="text-rose-500">*</span>
              </label>
              <Input
                id="learner-full-name"
                autoComplete="name"
                autoFocus
                placeholder="e.g. Alejandro Morales"
                aria-invalid={errors.fullName ? "true" : undefined}
                aria-describedby={
                  errors.fullName ? "learner-full-name-error" : undefined
                }
                {...register("fullName")}
              />
              {errors.fullName ? (
                <p
                  id="learner-full-name-error"
                  className="mt-1 text-xs text-rose-600"
                >
                  {errors.fullName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="learner-email"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Work email <span className="text-rose-500">*</span>
              </label>
              <Input
                id="learner-email"
                type="email"
                autoComplete="email"
                placeholder="e.g. a.morales@bbva-corp.es"
                aria-invalid={errors.email ? "true" : undefined}
                aria-describedby={
                  errors.email ? "learner-email-error" : undefined
                }
                {...register("email")}
              />
              {errors.email ? (
                <p
                  id="learner-email-error"
                  className="mt-1 text-xs text-rose-600"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="learner-level"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  English level (CEFR)
                </label>
                <Controller
                  control={control}
                  name="englishLevel"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="learner-level">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CEFR_LEVELS.map((level) => (
                          <SelectItem key={level} value={level}>
                            {formatCefrLabel(level)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="learner-status"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Status
                </label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="learner-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LEARNER_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {LEARNER_STATUS_LABELS[status]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="learner-plan"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Subscription plan
                </label>
                <Controller
                  control={control}
                  name="planId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="learner-plan">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {plans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name} — {formatFcfa(plan.priceAmount)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="learner-enrolled-at"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Enrollment / Payment date
                </label>
                <Input
                  id="learner-enrolled-at"
                  type="date"
                  aria-invalid={errors.enrolledAt ? "true" : undefined}
                  {...register("enrolledAt")}
                />
                {errors.enrolledAt ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.enrolledAt.message}
                  </p>
                ) : null}
              </div>
            </div>

            {!isEditing ? (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-700">
                    Payment schedule
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handlePaymentModeChange("full")}
                      className={cn(
                        "h-9 rounded-lg border text-xs font-medium transition-colors",
                        paymentMode === "full"
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      Full payment ({formatFcfa(planPrice)})
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePaymentModeChange("installment")}
                      className={cn(
                        "h-9 rounded-lg border text-xs font-medium transition-colors",
                        paymentMode === "installment"
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      2 installments
                    </button>
                  </div>
                </div>

                {paymentMode === "installment" ? (
                  <div className="space-y-3 border-t border-slate-200 pt-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="learner-paid-amount"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          Amount paid now (FCFA)
                        </label>
                        <Input
                          id="learner-paid-amount"
                          type="number"
                          min={1}
                          max={Math.max(1, planPrice - 1)}
                          step={500}
                          {...register("paidAmountFcfa")}
                        />
                      </div>

                      <div className="flex flex-col justify-end">
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                          <p className="text-[11px] font-medium text-amber-800">
                            Remaining balance
                          </p>
                          <p className="font-mono text-sm font-bold text-amber-950">
                            {formatFcfa(remainingBalance)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-slate-700">
                        Second installment due date
                      </span>
                      <div className="mb-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleDueModeChange("30d")}
                          className={cn(
                            "h-8 rounded-lg border text-xs font-medium transition-colors",
                            installmentDueMode === "30d"
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          After 30 days
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDueModeChange("custom")}
                          className={cn(
                            "h-8 rounded-lg border text-xs font-medium transition-colors",
                            installmentDueMode === "custom"
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          Custom date
                        </button>
                      </div>
                      <Input
                        id="learner-second-due"
                        aria-label="Second payment due date"
                        type="date"
                        readOnly={installmentDueMode === "30d"}
                        {...register("secondPaymentDueDate")}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="learner-renewal-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Renewal date <span className="text-rose-500">*</span>
              </label>
              <Input
                id="learner-renewal-date"
                type="date"
                aria-invalid={errors.renewalDate ? "true" : undefined}
                aria-describedby={
                  errors.renewalDate ? "learner-renewal-error" : undefined
                }
                {...register("renewalDate")}
              />
              {errors.renewalDate ? (
                <p
                  id="learner-renewal-error"
                  className="mt-1 text-xs text-rose-600"
                >
                  {errors.renewalDate.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="learner-country"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Country
                </label>
                <Controller
                  control={control}
                  name="countryCode"
                  render={({ field }) => (
                    <CountrySelect
                      id="learner-country"
                      value={field.value}
                      onValueChange={field.onChange}
                    />
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="learner-company"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Company
                </label>
                <Input
                  id="learner-company"
                  autoComplete="organization"
                  placeholder="e.g. BBVA, Orange, MTN Group..."
                  {...register("companyName")}
                />
                {errors.companyName ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.companyName.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="learner-teacher"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Assigned teacher
              </label>
              <Controller
                control={control}
                name="teacherId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? "none"}
                    onValueChange={(val) =>
                      field.onChange(val === "none" ? null : val)
                    }
                  >
                    <SelectTrigger id="learner-teacher">
                      <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {teachers.map((teacher) => (
                        <SelectItem key={teacher.id} value={teacher.id}>
                          {teacher.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div>
              <label
                htmlFor="learner-notes"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Operations notes
              </label>
              <textarea
                id="learner-notes"
                rows={3}
                placeholder="Learning objectives, billing contact notes, or pause reasons..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-brand focus:outline-none"
                {...register("notes")}
              />
              {errors.notes ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.notes.message}
                </p>
              ) : null}
            </div>
          </DrawerBody>

          <DrawerFooter>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? isEditing
                  ? "Saving..."
                  : "Adding..."
                : isEditing
                  ? "Save changes"
                  : "Add learner"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
