"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { createPlanAction, updatePlanAction } from "@/app/(staff)/plans/actions";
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
import type { Plan } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { planFormSchema, type PlanFormValues } from "@/lib/validation/plan";

const DURATION_PRESETS = [30, 90] as const;

export interface PlanFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan?: Plan | null;
}

export function PlanFormDrawer({
  open,
  onOpenChange,
  plan,
}: PlanFormDrawerProps) {
  const isEditing = Boolean(plan);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [durationMode, setDurationMode] = React.useState<30 | 90 | "custom">(30);
  const drawerKey = open ? (plan?.id ?? "new") : "closed";
  const [prevDrawerKey, setPrevDrawerKey] = React.useState("closed");

  if (drawerKey !== prevDrawerKey) {
    setPrevDrawerKey(drawerKey);
    if (open) {
      setServerError(null);
      const days = plan?.billingPeriodDays ?? 30;
      if (days === 30) setDurationMode(30);
      else if (days === 90) setDurationMode(90);
      else setDurationMode("custom");
    }
  }

  const defaultValues = React.useMemo<PlanFormValues>(
    () => ({
      name: plan?.name ?? "",
      description: plan?.description ?? "",
      priceAmount: plan?.priceAmount ?? 75000,
      billingPeriodDays: plan?.billingPeriodDays ?? 30,
      sessionsPerMonth: plan?.sessionsPerMonth ?? 4,
      isActive: plan?.isActive ?? true,
    }),
    [plan]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof planFormSchema>, unknown, PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues,
  });

  React.useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, defaultValues, reset]);

  const handleSelectDuration = (mode: 30 | 90 | "custom") => {
    setDurationMode(mode);
    if (mode !== "custom") {
      setValue("billingPeriodDays", mode, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: PlanFormValues) => {
    setServerError(null);
    const res =
      isEditing && plan
        ? await updatePlanAction(plan.id, values)
        : await createPlanAction(values);

    if (!res.ok) {
      setServerError(res.error);
      return;
    }

    toast.success(
      isEditing ? `${res.data.name} plan updated` : `${res.data.name} plan added`
    );
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{isEditing ? "Edit plan" : "Add plan"}</DrawerTitle>
          <DrawerDescription>
            {isEditing
              ? "Update plan name, pricing in FCFA, billing duration, and call allowance."
              : "Create a new subscription plan with custom FCFA pricing and duration."}
          </DrawerDescription>
        </DrawerHeader>

        <form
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
                htmlFor="plan-name"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Plan name <span className="text-rose-500">*</span>
              </label>
              <Input
                id="plan-name"
                autoFocus
                placeholder="e.g. Booster, Booster+, CEP, Quarterly"
                {...register("name")}
              />
              {errors.name ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="plan-price"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Price (FCFA) <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="plan-price"
                  type="number"
                  min={0}
                  step={500}
                  {...register("priceAmount")}
                />
                {errors.priceAmount ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.priceAmount.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="plan-calls"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Calls per month <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="plan-calls"
                  type="number"
                  min={1}
                  max={100}
                  {...register("sessionsPerMonth")}
                />
                {errors.sessionsPerMonth ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.sessionsPerMonth.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Duration (days) <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {DURATION_PRESETS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => handleSelectDuration(days)}
                    className={cn(
                      "h-9 rounded-lg border text-xs font-medium transition-colors",
                      durationMode === days
                        ? "border-brand bg-brand text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    {days} days
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSelectDuration("custom")}
                  className={cn(
                    "h-9 rounded-lg border text-xs font-medium transition-colors",
                    durationMode === "custom"
                      ? "border-brand bg-brand text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  Custom
                </button>
              </div>

              {durationMode === "custom" ? (
                <div className="mt-2.5">
                  <label
                    htmlFor="plan-custom-days"
                    className="mb-1 block text-xs text-slate-500"
                  >
                    Enter custom duration in days (1–730)
                  </label>
                  <Input
                    id="plan-custom-days"
                    type="number"
                    min={1}
                    max={730}
                    {...register("billingPeriodDays")}
                  />
                </div>
              ) : null}

              {errors.billingPeriodDays ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.billingPeriodDays.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="plan-description"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="plan-description"
                rows={3}
                placeholder="Outline coaching cadence, target learners, and deliverables..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-brand focus:outline-none"
                {...register("description")}
              />
              {errors.description ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.description.message}
                </p>
              ) : null}
            </div>

            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                  />
                  <span>Active plan (available for enrollments &amp; renewals)</span>
                </label>
              )}
            />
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
                  : "Creating..."
                : isEditing
                  ? "Save plan"
                  : "Add plan"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
