"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import {
  createLearnerAction,
  updateLearnerAction,
} from "@/app/(staff)/learners/actions";
import { CountrySelect } from "@/components/learners/country-select";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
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
import type {
  LearnerOverview,
  Plan,
  SchoolClass,
  Teacher,
} from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import {
  computeDiscountBreakdown,
  getDefaultFirstInstallmentFcfa,
  type DiscountType,
} from "@/lib/domain/payment-methods";
import {
  getDefaultDialCodeForCountry,
  PHONE_CODES,
} from "@/lib/domain/phone-codes";
import {
  addDaysToIso,
  DEFAULT_INSTALLMENT_DELAY_DAYS,
  formatAppDate,
  getTodayIsoInParis,
} from "@/lib/domain/renewal";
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
  classes?: SchoolClass[];
}

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export function LearnerFormDrawer({
  open,
  onOpenChange,
  learner,
  plans,
  teachers,
  classes = [],
}: LearnerFormDrawerProps) {
  const isEditing = Boolean(learner);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [installmentDueMode, setInstallmentDueMode] = React.useState<
    "30d" | "custom"
  >("30d");
  const [renewalManuallyEdited, setRenewalManuallyEdited] =
    React.useState(false);
  const [dialCodeManuallyEdited, setDialCodeManuallyEdited] =
    React.useState(false);
  const drawerKey = open ? (learner?.id ?? "new") : "closed";
  const [prevDrawerKey, setPrevDrawerKey] = React.useState("closed");

  if (drawerKey !== prevDrawerKey) {
    setPrevDrawerKey(drawerKey);
    if (open) {
      setServerError(null);
      setInstallmentDueMode("30d");
      setRenewalManuallyEdited(false);
      setDialCodeManuallyEdited(Boolean(learner?.phoneCountryCode));
    }
  }

  const getInitialValues = React.useCallback((): LearnerFormValues => {
    const today = getTodayIsoInParis();
    const enrolled = learner?.enrolledAt || today;
    const countryCode = learner?.countryCode ?? "";
    const existingPlan = learner?.planId
      ? plans.find((p) => p.id === learner.planId)
      : undefined;
    return {
      fullName: learner?.fullName ?? "",
      email: learner?.email ?? "",
      phoneCountryCode:
        learner?.phoneCountryCode ||
        (countryCode ? getDefaultDialCodeForCountry(countryCode) : ""),
      phoneNumber: learner?.phoneNumber ?? "",
      englishLevel:
        learner?.englishLevel ?? ("" as unknown as LearnerFormValues["englishLevel"]),
      planId: learner?.planId ?? "",
      countryCode,
      status: learner?.status ?? "active",
      companyName: learner?.companyName ?? "",
      teacherId: learner?.teacherId ?? null,
      classId: learner?.classId ?? null,
      enrolledAt: enrolled,
      renewalDate: learner?.renewalDate ?? "",
      paymentMode: "full",
      paidAmountFcfa: existingPlan?.priceAmount ?? 0,
      secondPaymentDueDate: addDaysToIso(enrolled, DEFAULT_INSTALLMENT_DELAY_DAYS),
      discountType: "none",
      discountValue: 0,
      churnedAt: learner?.churnedAt ?? null,
      pausedAt: learner?.pausedAt ?? null,
      pauseDays: learner?.pauseDays ?? null,
      pauseUntil: learner?.pauseUntil ?? null,
      notes: learner?.notes ?? "",
    };
  }, [learner, plans]);

  const defaultValues = React.useMemo<LearnerFormValues>(
    () => getInitialValues(),
    [getInitialValues]
  );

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
      reset(getInitialValues());
    }
  }, [open, getInitialValues, reset]);

  const [
    selectedPlanId,
    watchedStatus,
    paymentMode,
    paidAmountFcfa,
    enrolledAt,
    renewalDateValue,
    secondDueValue,
    discountType,
    discountValue,
    pausedAtValue,
    pauseDaysValue,
  ] = useWatch({
    control,
    name: [
      "planId",
      "status",
      "paymentMode",
      "paidAmountFcfa",
      "enrolledAt",
      "renewalDate",
      "secondPaymentDueDate",
      "discountType",
      "discountValue",
      "pausedAt",
      "pauseDays",
    ],
  });

  const selectedPlan =
    plans.find((p) => p.id === selectedPlanId) ?? null;
  const planPrice = selectedPlan?.priceAmount ?? 0;
  const planDurationDays = selectedPlan?.billingPeriodDays ?? 30;
  const { discountFcfa, netPriceFcfa } = computeDiscountBreakdown(
    planPrice,
    (discountType ?? "none") as DiscountType,
    Number(discountValue ?? 0)
  );
  const numericPaid = Number.isFinite(Number(paidAmountFcfa))
    ? Math.max(0, Number(paidAmountFcfa))
    : 0;
  const remainingBalance = Math.max(0, netPriceFcfa - numericPaid);

  const resolveInstallmentForPlan = (
    plan: Plan | null | undefined,
    effectiveNetPrice: number
  ) => {
    if (effectiveNetPrice <= 1) return effectiveNetPrice;
    const baseDefault = getDefaultFirstInstallmentFcfa(plan);
    return baseDefault < effectiveNetPrice
      ? baseDefault
      : Math.round(effectiveNetPrice / 2);
  };

  const handlePlanChange = (
    nextPlanId: string,
    fieldOnChange: (val: string) => void
  ) => {
    fieldOnChange(nextPlanId);
    const chosen = plans.find((p) => p.id === nextPlanId);
    if (!chosen) return;

    const baseEnrolled = enrolledAt || getTodayIsoInParis();
    setRenewalManuallyEdited(false);
    setValue("renewalDate", addDaysToIso(baseEnrolled, chosen.billingPeriodDays), {
      shouldValidate: true,
    });

    const { netPriceFcfa: nextNet } = computeDiscountBreakdown(
      chosen.priceAmount,
      (discountType ?? "none") as DiscountType,
      Number(discountValue ?? 0)
    );

    if (paymentMode === "installment") {
      setValue("paidAmountFcfa", resolveInstallmentForPlan(chosen, nextNet));
      if (installmentDueMode !== "custom") {
        setValue(
          "secondPaymentDueDate",
          addDaysToIso(baseEnrolled, DEFAULT_INSTALLMENT_DELAY_DAYS)
        );
      }
    } else {
      setValue("paidAmountFcfa", nextNet);
    }
  };

  const handleDiscountTypeChange = (nextType: DiscountType) => {
    setValue("discountType", nextType, { shouldValidate: true });
    const nextVal = nextType === "none" ? 0 : Number(discountValue ?? 0);
    if (nextType === "none") {
      setValue("discountValue", 0, { shouldValidate: true });
    }
    const { netPriceFcfa: nextNet } = computeDiscountBreakdown(
      planPrice,
      nextType,
      nextVal
    );
    if (nextNet === 0 && paymentMode === "installment") {
      setValue("paymentMode", "full");
      setValue("paidAmountFcfa", 0);
      return;
    }
    setValue(
      "paidAmountFcfa",
      paymentMode === "installment"
        ? resolveInstallmentForPlan(selectedPlan, nextNet)
        : nextNet
    );
  };

  const handleDiscountValueChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const raw = e.target.value;
    const parsed = raw === "" ? 0 : Number(raw);
    const safeVal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setValue("discountValue", safeVal, { shouldValidate: true });
    const { netPriceFcfa: nextNet } = computeDiscountBreakdown(
      planPrice,
      (discountType ?? "none") as DiscountType,
      safeVal
    );
    if (nextNet === 0 && paymentMode === "installment") {
      setValue("paymentMode", "full");
      setValue("paidAmountFcfa", 0);
      return;
    }
    setValue(
      "paidAmountFcfa",
      paymentMode === "installment"
        ? resolveInstallmentForPlan(selectedPlan, nextNet)
        : nextNet
    );
  };

  const handleEnrolledAtChange = (nextIso: string) => {
    setValue("enrolledAt", nextIso, { shouldValidate: true });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextIso)) return;

    if (!renewalManuallyEdited && selectedPlan) {
      setValue(
        "renewalDate",
        addDaysToIso(nextIso, selectedPlan.billingPeriodDays),
        { shouldValidate: true }
      );
    }

    if (paymentMode === "installment" && installmentDueMode !== "custom") {
      setValue(
        "secondPaymentDueDate",
        addDaysToIso(nextIso, DEFAULT_INSTALLMENT_DELAY_DAYS)
      );
    }
  };

  const handlePaymentModeChange = (mode: "full" | "installment") => {
    setValue("paymentMode", mode);
    const base = enrolledAt || getTodayIsoInParis();
    if (mode === "installment") {
      setValue(
        "paidAmountFcfa",
        resolveInstallmentForPlan(selectedPlan, netPriceFcfa)
      );
      setInstallmentDueMode("30d");
      setValue(
        "secondPaymentDueDate",
        addDaysToIso(base, DEFAULT_INSTALLMENT_DELAY_DAYS)
      );
    } else {
      setValue("paidAmountFcfa", netPriceFcfa);
    }
  };

  const handleDueModeChange = (mode: "30d" | "custom") => {
    setInstallmentDueMode(mode);
    if (mode !== "custom") {
      const base = enrolledAt || getTodayIsoInParis();
      setValue(
        "secondPaymentDueDate",
        addDaysToIso(base, DEFAULT_INSTALLMENT_DELAY_DAYS)
      );
    }
  };

  const handleStatusFieldChange = (
    nextStatus: string,
    fieldOnChange: (val: string) => void
  ) => {
    fieldOnChange(nextStatus);
    if (nextStatus === "paused" && learner?.status === "paused") {
      setValue("pausedAt", learner.pausedAt ?? null);
      setValue("pauseDays", learner.pauseDays ?? null);
      setValue("pauseUntil", learner.pauseUntil ?? null);
    } else if (nextStatus === "churn" && learner?.churnedAt) {
      setValue("churnedAt", learner.churnedAt);
    }
  };

  const onSubmit = async (values: LearnerFormValues) => {
    setServerError(null);
    if (
      !isEditing &&
      values.paymentMode === "installment" &&
      netPriceFcfa > 0 &&
      (values.paidAmountFcfa === undefined ||
        values.paidAmountFcfa <= 0 ||
        values.paidAmountFcfa >= netPriceFcfa)
    ) {
      setServerError(
        `For 2 installments, initial payment must be between 1 and ${formatFcfa(Math.max(1, netPriceFcfa - 1))}.`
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

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Phone number
              </span>
              <div className="grid grid-cols-[175px_1fr] gap-2">
                <Controller
                  control={control}
                  name="phoneCountryCode"
                  render={({ field }) => (
                    <Select
                      value={field.value || ""}
                      onValueChange={(nextCode) => {
                        setDialCodeManuallyEdited(true);
                        field.onChange(nextCode);
                      }}
                    >
                      <SelectTrigger aria-label="Phone country code">
                        <SelectValue placeholder="Code" />
                      </SelectTrigger>
                      <SelectContent>
                        {PHONE_CODES.map((opt) => (
                          <SelectItem
                            key={`${opt.countryCode}-${opt.code}`}
                            value={opt.code}
                          >
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <Input
                  id="learner-phone-number"
                  type="tel"
                  autoComplete="tel-national"
                  placeholder="07 00 00 00 00"
                  aria-invalid={errors.phoneNumber ? "true" : undefined}
                  {...register("phoneNumber")}
                />
              </div>
              {errors.phoneNumber ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.phoneNumber.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="learner-level"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  English level (CEFR) <span className="text-rose-500">*</span>
                </label>
                <Controller
                  control={control}
                  name="englishLevel"
                  render={({ field }) => (
                    <Select
                      value={field.value || ""}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger
                        id="learner-level"
                        aria-invalid={errors.englishLevel ? "true" : undefined}
                      >
                        <SelectValue placeholder="Select English level" />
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
                {errors.englishLevel ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.englishLevel.message}
                  </p>
                ) : null}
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
                    <Select
                      value={field.value}
                      onValueChange={(val) =>
                        handleStatusFieldChange(val, field.onChange)
                      }
                    >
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

            {watchedStatus === "paused" ? (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                <p className="text-xs font-semibold text-amber-950">
                  Pause schedule (subscription days will be frozen)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="learner-paused-at"
                      className="mb-1 block text-[11px] font-medium text-amber-900"
                    >
                      Pause start
                    </label>
                    <Controller
                      control={control}
                      name="pausedAt"
                      render={({ field }) => (
                        <AppDateInput
                          id="learner-paused-at"
                          value={field.value ?? ""}
                          onChange={(iso) => {
                            field.onChange(iso);
                            const days = Number(pauseDaysValue ?? 0);
                            if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && days >= 1) {
                              setValue("pauseUntil", addDaysToIso(iso, days));
                            }
                          }}
                        />
                      )}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="learner-pause-days"
                      className="mb-1 block text-[11px] font-medium text-amber-900"
                    >
                      Days
                    </label>
                    <Input
                      id="learner-pause-days"
                      type="number"
                      min={1}
                      max={730}
                      placeholder="Days"
                      value={
                        typeof pauseDaysValue === "number"
                          ? pauseDaysValue
                          : typeof pauseDaysValue === "string"
                            ? pauseDaysValue
                            : ""
                      }
                      onChange={(e) => {
                        if (e.target.value === "") {
                          setValue("pauseDays", null);
                          return;
                        }
                        const val = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(val) && val >= 1 && val <= 730) {
                          setValue("pauseDays", val);
                          if (pausedAtValue && /^\d{4}-\d{2}-\d{2}$/.test(pausedAtValue)) {
                            setValue("pauseUntil", addDaysToIso(pausedAtValue, val));
                          }
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="learner-pause-until"
                      className="mb-1 block text-[11px] font-medium text-amber-900"
                    >
                      Return date
                    </label>
                    <Controller
                      control={control}
                      name="pauseUntil"
                      render={({ field }) => (
                        <AppDateInput
                          id="learner-pause-until"
                          value={field.value ?? ""}
                          onChange={(iso) => field.onChange(iso)}
                        />
                      )}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {watchedStatus === "churn" ? (
              <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5">
                <label
                  htmlFor="learner-churned-at"
                  className="block text-xs font-semibold text-rose-950"
                >
                  Churn date
                </label>
                <Controller
                  control={control}
                  name="churnedAt"
                  render={({ field }) => (
                    <AppDateInput
                      id="learner-churned-at"
                      value={field.value ?? ""}
                      onChange={(iso) => field.onChange(iso)}
                    />
                  )}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="learner-plan"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Subscription plan <span className="text-rose-500">*</span>
                </label>
                <Controller
                  control={control}
                  name="planId"
                  render={({ field }) => (
                    <Select
                      value={field.value || ""}
                      onValueChange={(nextId) =>
                        handlePlanChange(nextId, field.onChange)
                      }
                    >
                      <SelectTrigger
                        id="learner-plan"
                        aria-invalid={errors.planId ? "true" : undefined}
                      >
                        <SelectValue placeholder="Select subscription plan" />
                      </SelectTrigger>
                      <SelectContent>
                        {plans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name} — {formatFcfa(plan.priceAmount)} (
                            {plan.billingPeriodDays}d)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.planId ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.planId.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="learner-enrolled-at"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Enrollment / Payment date
                </label>
                <Controller
                  control={control}
                  name="enrolledAt"
                  render={({ field }) => (
                    <AppDateInput
                      id="learner-enrolled-at"
                      value={field.value ?? ""}
                      onChange={handleEnrolledAtChange}
                      aria-invalid={errors.enrolledAt ? "true" : undefined}
                    />
                  )}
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
                        onClick={() => handleDiscountTypeChange(opt.key)}
                        className={cn(
                          "h-8 rounded-lg border px-2 text-xs font-medium transition-colors",
                          (discountType ?? "none") === opt.key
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
                          htmlFor="learner-discount-value"
                          className="mb-1 block text-[11px] font-medium text-slate-600"
                        >
                          {discountType === "fixed"
                            ? "Reduction amount (FCFA)"
                            : "Reduction percentage (%)"}
                        </label>
                        <Input
                          id="learner-discount-value"
                          type="number"
                          min={0}
                          max={discountType === "percent" ? 100 : planPrice}
                          step={1}
                          value={Number(discountValue ?? 0) || 0}
                          onChange={handleDiscountValueChange}
                        />
                        {errors.discountValue ? (
                          <p className="mt-1 text-xs text-rose-600">
                            {errors.discountValue.message}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-col justify-end">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                          <p className="text-[11px] text-emerald-800">
                            Net payable ({discountFcfa > 0 ? `-${formatFcfa(discountFcfa)}` : "0 FCFA"})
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
                      disabled={!selectedPlan}
                      onClick={() => handlePaymentModeChange("full")}
                      className={cn(
                        "h-9 rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                        paymentMode === "full"
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {selectedPlan
                        ? `Full payment (${formatFcfa(netPriceFcfa)})`
                        : "Full payment"}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedPlan || netPriceFcfa <= 1}
                      onClick={() => handlePaymentModeChange("installment")}
                      className={cn(
                        "h-9 rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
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
                          max={Math.max(1, netPriceFcfa - 1)}
                          step={1}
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
                            "h-8 rounded-lg border px-2 text-xs font-medium transition-colors",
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
                            "h-8 rounded-lg border px-2 text-xs font-medium transition-colors",
                            installmentDueMode === "custom"
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          Custom date
                        </button>
                      </div>
                      <Controller
                        control={control}
                        name="secondPaymentDueDate"
                        render={({ field }) => (
                          <AppDateInput
                            id="learner-second-due"
                            aria-label="Second payment due date"
                            readOnly={installmentDueMode !== "custom"}
                            value={field.value ?? ""}
                            onChange={(iso) => field.onChange(iso)}
                          />
                        )}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                  <span>
                    Next payment (
                    {paymentMode === "installment"
                      ? "2nd installment"
                      : selectedPlan
                        ? `Renewal · ${planDurationDays}d`
                        : "Renewal"}
                    ):
                  </span>
                  <span className="font-mono font-semibold text-brand">
                    {paymentMode === "installment"
                      ? secondDueValue
                        ? formatAppDate(secondDueValue)
                        : "—"
                      : renewalDateValue
                        ? formatAppDate(renewalDateValue)
                        : "Select a plan"}
                  </span>
                </div>
              </div>
            ) : null}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="learner-renewal-date"
                  className="block text-xs font-medium text-slate-700"
                >
                  Subscription renewal date <span className="text-rose-500">*</span>
                </label>
                <span className="font-mono text-[11px] text-slate-400">
                  {selectedPlan
                    ? `Plan cycle: ${planDurationDays} days`
                    : "Select a plan first"}
                </span>
              </div>
              <Controller
                control={control}
                name="renewalDate"
                render={({ field }) => (
                  <AppDateInput
                    id="learner-renewal-date"
                    value={field.value ?? ""}
                    onChange={(iso) => {
                      setRenewalManuallyEdited(true);
                      field.onChange(iso);
                    }}
                    aria-invalid={errors.renewalDate ? "true" : undefined}
                    aria-describedby={
                      errors.renewalDate ? "learner-renewal-error" : undefined
                    }
                  />
                )}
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
                  Country <span className="text-rose-500">*</span>
                </label>
                <Controller
                  control={control}
                  name="countryCode"
                  render={({ field }) => (
                    <CountrySelect
                      id="learner-country"
                      value={field.value ?? ""}
                      placeholder="Select country"
                      onValueChange={(nextCountry) => {
                        field.onChange(nextCountry);
                        if (!isEditing && !dialCodeManuallyEdited) {
                          setValue(
                            "phoneCountryCode",
                            getDefaultDialCodeForCountry(nextCountry)
                          );
                        }
                      }}
                    />
                  )}
                />
                {errors.countryCode ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.countryCode.message}
                  </p>
                ) : null}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  htmlFor="learner-class"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Class (optional)
                </label>
                <Controller
                  control={control}
                  name="classId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? "none"}
                      onValueChange={(val) =>
                        field.onChange(val === "none" ? null : val)
                      }
                    >
                      <SelectTrigger id="learner-class">
                        <SelectValue placeholder="Unassigned / None" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned / None</SelectItem>
                        {classes.map((cls) => (
                          <SelectItem key={cls.id} value={cls.id}>
                            {cls.name}
                            {cls.cefrLevel ? ` (${cls.cefrLevel})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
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
