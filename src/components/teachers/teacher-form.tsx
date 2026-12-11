"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  createTeacherAction,
  updateTeacherAction,
} from "@/app/(staff)/teachers/actions";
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
import type { Teacher } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/domain/payment-methods";
import { formatTeacherPhone, PHONE_CODES } from "@/lib/domain/phone-codes";
import { cn } from "@/lib/utils";
import {
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  teacherFormSchema,
  type TeacherFormValues,
} from "@/lib/validation/teacher";

export interface TeacherFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacher?: Teacher | null;
}

export function TeacherFormDrawer({
  open,
  onOpenChange,
  teacher,
}: TeacherFormDrawerProps) {
  const isEditing = Boolean(teacher);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const drawerKey = open ? (teacher?.id ?? "new") : "closed";
  const [prevDrawerKey, setPrevDrawerKey] = React.useState("closed");

  if (drawerKey !== prevDrawerKey) {
    setPrevDrawerKey(drawerKey);
    if (open) {
      setServerError(null);
    }
  }

  const defaultValues = React.useMemo<TeacherFormValues>(
    () => ({
      fullName: teacher?.fullName ?? "",
      email: teacher?.email ?? "",
      phoneCountryCode: teacher?.phoneCountryCode ?? "+225",
      phoneNumber: teacher?.phoneNumber ?? "",
      countryCode: teacher?.countryCode ?? "CI",
      classesTaught: teacher?.classesTaught ?? ["B1", "B2"],
      paymentMethods:
        teacher?.paymentMethods && teacher.paymentMethods.length > 0
          ? teacher.paymentMethods
          : [{ method: "Wave", phoneNumber: "" }],
      status: teacher?.status ?? "active",
    }),
    [teacher]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TeacherFormValues>({
    resolver: zodResolver(teacherFormSchema),
    defaultValues,
  });

  React.useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, defaultValues, reset]);

  const [classesTaught, paymentMethods, primaryCallingCode, primaryPhone] =
    useWatch({
      control,
      name: [
        "classesTaught",
        "paymentMethods",
        "phoneCountryCode",
        "phoneNumber",
      ],
    });

  const toggleClass = (level: CefrLevel) => {
    const exists = classesTaught.includes(level);
    const next = exists
      ? classesTaught.filter((item) => item !== level)
      : [...classesTaught, level];
    setValue("classesTaught", next, { shouldValidate: true });
  };

  const togglePaymentMethod = (method: PaymentMethod) => {
    const exists = paymentMethods.some((pm) => pm.method === method);
    const next = exists
      ? paymentMethods.filter((pm) => pm.method !== method)
      : [
          ...paymentMethods,
          {
            method,
            phoneNumber: formatTeacherPhone(primaryCallingCode, primaryPhone),
          },
        ];
    setValue("paymentMethods", next, { shouldValidate: true });
  };

  const updatePaymentPhone = (method: PaymentMethod, phone: string) => {
    const next = paymentMethods.map((pm) =>
      pm.method === method ? { ...pm, phoneNumber: phone } : pm
    );
    setValue("paymentMethods", next, { shouldValidate: true });
  };

  const onSubmit = async (values: TeacherFormValues) => {
    setServerError(null);
    const result =
      isEditing && teacher
        ? await updateTeacherAction(teacher.id, values)
        : await createTeacherAction(values);

    if (!result.ok) {
      setServerError(result.error);
      return;
    }

    toast.success(
      isEditing
        ? `${result.data.fullName} updated`
        : `${result.data.fullName} added to teachers`
    );
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>
            {isEditing ? "Edit teacher" : "Add teacher"}
          </DrawerTitle>
          <DrawerDescription>
            {isEditing
              ? "Update teacher contact info, CEFR classes taught, and payout methods."
              : "Onboard a new English teacher with their contact phone, taught levels, and payment methods."}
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
                htmlFor="teacher-full-name"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Full name <span className="text-rose-500">*</span>
              </label>
              <Input
                id="teacher-full-name"
                autoFocus
                placeholder="e.g. Amélie Moreau"
                {...register("fullName")}
              />
              {errors.fullName ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.fullName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="teacher-email"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Email <span className="text-rose-500">*</span>
              </label>
              <Input
                id="teacher-email"
                type="email"
                placeholder="e.g. a.moreau@dialektos.io"
                {...register("email")}
              />
              {errors.email ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Phone number <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-[180px_1fr] gap-2">
                <Controller
                  control={control}
                  name="phoneCountryCode"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="Country calling code">
                        <SelectValue />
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
                  aria-label="Phone number"
                  placeholder="07 58 31 44 19"
                  {...register("phoneNumber")}
                />
              </div>
              {errors.phoneCountryCode || errors.phoneNumber ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.phoneCountryCode?.message ??
                    errors.phoneNumber?.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="teacher-country"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Country
                </label>
                <Controller
                  control={control}
                  name="countryCode"
                  render={({ field }) => (
                    <CountrySelect
                      id="teacher-country"
                      value={field.value}
                      onValueChange={field.onChange}
                    />
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-status"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Status
                </label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="teacher-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TEACHER_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {TEACHER_STATUS_LABELS[st]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Classes taught (CEFR levels){" "}
                <span className="text-rose-500">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {CEFR_LEVELS.map((level) => {
                  const selected = classesTaught.includes(level);
                  return (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleClass(level)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors",
                        selected
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {selected ? (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      <span>{formatCefrLabel(level)}</span>
                    </button>
                  );
                })}
              </div>
              {errors.classesTaught ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.classesTaught.message}
                </p>
              ) : null}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Payment methods &amp; phone numbers{" "}
                <span className="text-rose-500">*</span>
              </span>
              <div className="space-y-2.5">
                {PAYMENT_METHODS.map((method) => {
                  const entry = paymentMethods.find(
                    (pm) => pm.method === method
                  );
                  const enabled = Boolean(entry);

                  return (
                    <div
                      key={method}
                      className={cn(
                        "rounded-lg border p-3 transition-colors",
                        enabled
                          ? "border-brand/40 bg-brand-soft/25"
                          : "border-slate-200 bg-white"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => togglePaymentMethod(method)}
                            className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                          />
                          <span>{PAYMENT_METHOD_LABELS[method]}</span>
                        </label>
                      </div>

                      {enabled && entry ? (
                        <div className="mt-2.5">
                          <Input
                            aria-label={`${method} phone number`}
                            value={entry.phoneNumber}
                            onChange={(e) =>
                              updatePaymentPhone(method, e.target.value)
                            }
                            placeholder={`Phone number for ${method} (e.g. +225 07 58 31 44 19)`}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {errors.paymentMethods ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.paymentMethods.message ??
                    "Please enter valid phone numbers for each selected payment method."}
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
                  : "Add teacher"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
