"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Mail,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Save,
  Trash2,
  UserX,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  changeTeacherStatusAction,
  deleteTeacherAction,
  updateTeacherClassesAction,
  updateTeacherPaymentMethodsAction,
} from "@/app/(staff)/teachers/actions";
import { CountryCell } from "@/components/learners/country-cell";
import { LevelBadge } from "@/components/learners/level-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { TeacherFormDrawer } from "@/components/teachers/teacher-form";
import { TeacherStatusBadge } from "@/components/teachers/teacher-status-badge";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import type { TeacherDetail, TeacherPaymentMethod } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/domain/payment-methods";
import { formatTeacherPhone } from "@/lib/domain/phone-codes";
import { cn } from "@/lib/utils";

export function TeacherDetailView({ teacher }: { teacher: TeacherDetail }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = React.useState(false);
  const [isStatusPending, startStatusTransition] = React.useTransition();

  // Independent state & save transition for Classes Taught
  const [classesTaught, setClassesTaught] = React.useState<CefrLevel[]>(
    teacher.classesTaught
  );
  const [classesError, setClassesError] = React.useState<string | null>(null);
  const [isSavingClasses, startSaveClasses] = React.useTransition();

  // Independent state & save transition for Payment Methods
  const [paymentMethods, setPaymentMethods] = React.useState<
    TeacherPaymentMethod[]
  >(teacher.paymentMethods);
  const [editingMethod, setEditingMethod] =
    React.useState<PaymentMethod | null>(null);
  const [editingPhoneDraft, setEditingPhoneDraft] = React.useState("");
  const [addingMethodOpen, setAddingMethodOpen] = React.useState(false);
  const [newMethod, setNewMethod] = React.useState<PaymentMethod | "">("");
  const [newMethodPhone, setNewMethodPhone] = React.useState("");
  const [paymentsError, setPaymentsError] = React.useState<string | null>(null);
  const [isSavingPayments, startSavePayments] = React.useTransition();

  const [prevTeacher, setPrevTeacher] = React.useState(teacher);
  if (teacher !== prevTeacher) {
    setPrevTeacher(teacher);
    setClassesTaught(teacher.classesTaught);
    setPaymentMethods(teacher.paymentMethods);
    setEditingMethod(null);
    setAddingMethodOpen(false);
  }

  const classesDirty =
    classesTaught.length !== teacher.classesTaught.length ||
    classesTaught.some((lvl) => !teacher.classesTaught.includes(lvl));

  const availableMethods = PAYMENT_METHODS.filter(
    (m) => !paymentMethods.some((pm) => pm.method === m)
  );

  const toggleClass = (level: CefrLevel) => {
    setClassesError(null);
    setClassesTaught((prev) =>
      prev.includes(level)
        ? prev.filter((item) => item !== level)
        : [...prev, level]
    );
  };

  const handleSaveClasses = (e: React.FormEvent) => {
    e.preventDefault();
    setClassesError(null);
    startSaveClasses(async () => {
      const res = await updateTeacherClassesAction(teacher.id, {
        classesTaught,
      });
      if (!res.ok) {
        setClassesError(res.error);
        return;
      }
      toast.success("Classes taught saved — assigned learners updated");
    });
  };

  const startEditMethod = (pm: TeacherPaymentMethod) => {
    setPaymentsError(null);
    setAddingMethodOpen(false);
    setEditingMethod(pm.method);
    setEditingPhoneDraft(pm.phoneNumber);
  };

  const handleSaveEditedMethod = (method: PaymentMethod) => {
    setPaymentsError(null);
    const next = paymentMethods.map((pm) =>
      pm.method === method ? { ...pm, phoneNumber: editingPhoneDraft } : pm
    );
    startSavePayments(async () => {
      const res = await updateTeacherPaymentMethodsAction(teacher.id, {
        paymentMethods: next,
      });
      if (!res.ok) {
        setPaymentsError(res.error);
        return;
      }
      setPaymentMethods(res.data.paymentMethods);
      setEditingMethod(null);
      toast.success(`${method} payment method updated`);
    });
  };

  const handleRemovePaymentMethod = (method: PaymentMethod) => {
    if (paymentMethods.length <= 1) {
      setPaymentsError("At least one payment method is required.");
      return;
    }
    setPaymentsError(null);
    const next = paymentMethods.filter((pm) => pm.method !== method);
    startSavePayments(async () => {
      const res = await updateTeacherPaymentMethodsAction(teacher.id, {
        paymentMethods: next,
      });
      if (!res.ok) {
        setPaymentsError(res.error);
        return;
      }
      setPaymentMethods(res.data.paymentMethods);
      setEditingMethod(null);
      toast.success(`${method} payment method removed`);
    });
  };

  const handleOpenAddMethod = () => {
    setPaymentsError(null);
    setEditingMethod(null);
    setNewMethod(availableMethods[0] ?? "");
    setNewMethodPhone(
      formatTeacherPhone(teacher.phoneCountryCode, teacher.phoneNumber)
    );
    setAddingMethodOpen(true);
  };

  const handleSaveNewMethod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMethod) {
      setPaymentsError("Select a payment method to add.");
      return;
    }
    setPaymentsError(null);
    const next = [
      ...paymentMethods,
      { method: newMethod, phoneNumber: newMethodPhone },
    ];
    startSavePayments(async () => {
      const res = await updateTeacherPaymentMethodsAction(teacher.id, {
        paymentMethods: next,
      });
      if (!res.ok) {
        setPaymentsError(res.error);
        return;
      }
      setPaymentMethods(res.data.paymentMethods);
      setAddingMethodOpen(false);
      toast.success(`${newMethod} payment method added`);
    });
  };

  const handleStatusChange = (status: "active" | "churn", label: string) => {
    startStatusTransition(async () => {
      const res = await changeTeacherStatusAction(teacher.id, status);
      if (res.ok) {
        toast.success(`${teacher.fullName} marked as ${label}`);
      } else {
        toast.error(res.error);
      }
    });
  };

  const handleRemoveTeacher = () => {
    startStatusTransition(async () => {
      const res = await deleteTeacherAction(teacher.id);
      if (res.ok) {
        toast.success(`${teacher.fullName} removed`);
        router.push("/teachers");
      } else {
        toast.error(res.error);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/teachers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to teachers
        </Link>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={teacher.fullName} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                {teacher.fullName}
              </h1>
              <TeacherStatusBadge status={teacher.status} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-4 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {teacher.email}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {formatTeacherPhone(
                  teacher.phoneCountryCode,
                  teacher.phoneNumber
                )}
              </span>
              <CountryCell countryCode={teacher.countryCode} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {teacher.status !== "active" ? (
            <Button
              variant="secondary"
              disabled={isStatusPending}
              onClick={() => handleStatusChange("active", "Active")}
            >
              <PlayCircle
                className="h-4 w-4 text-emerald-500"
                aria-hidden="true"
              />
              Reactivate
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={isStatusPending}
              onClick={() => handleStatusChange("churn", "Churn")}
            >
              <UserX className="h-4 w-4 text-rose-500" aria-hidden="true" />
              Mark as churn
            </Button>
          )}
          <Button variant="primary" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit teacher
          </Button>
          <Button
            variant="danger"
            onClick={() => setConfirmRemoveOpen(true)}
            disabled={isStatusPending}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Classes Taught Section — independent Save button */}
        <form
          onSubmit={handleSaveClasses}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-card"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Classes Taught (CEFR)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Select the CEFR levels this teacher instructs. Assigned learners
              below update automatically based on selected classes.
            </p>

            {classesError ? (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {classesError}
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {CEFR_LEVELS.map((level) => {
                const selected = classesTaught.includes(level);
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleClass(level)}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-3 py-2.5 font-mono text-xs font-medium transition-colors",
                      selected
                        ? "border-brand bg-brand text-white shadow-xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <span>{formatCefrLabel(level)}</span>
                    {selected ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            {classesDirty ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setClassesTaught(teacher.classesTaught);
                  setClassesError(null);
                }}
              >
                Reset
              </Button>
            ) : null}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSavingClasses || !classesDirty}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {isSavingClasses ? "Saving..." : "Save classes"}
            </Button>
          </div>
        </form>

        {/* Payment Methods Section — locked by default, explicit Edit & Add buttons */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Wallet
                    className="h-4 w-4 text-slate-500"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Payment Methods &amp; Payout Numbers
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Existing payout channels are locked to prevent accidental edits.
                </p>
              </div>

              {availableMethods.length > 0 && !addingMethodOpen ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenAddMethod}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add payment method
                </Button>
              ) : null}
            </div>

            {paymentsError ? (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {paymentsError}
              </div>
            ) : null}

            <div className="mt-4 space-y-3">
              {paymentMethods.map((pm) => {
                const isEditingThis = editingMethod === pm.method;

                return (
                  <div
                    key={pm.method}
                    className={cn(
                      "rounded-lg border p-3.5 transition-colors",
                      isEditingThis
                        ? "border-brand/50 bg-brand-soft/20"
                        : "border-slate-200 bg-slate-50/50"
                    )}
                  >
                    {!isEditingThis ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="neutral">{pm.method}</Badge>
                            <span className="text-xs text-slate-500">
                              {PAYMENT_METHOD_LABELS[pm.method]}
                            </span>
                          </div>
                          <p className="font-mono text-sm font-medium text-slate-900">
                            {pm.phoneNumber}
                          </p>
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => startEditMethod(pm)}
                          disabled={isSavingPayments}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit payment method
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">
                            Editing {PAYMENT_METHOD_LABELS[pm.method]}
                          </span>
                          {paymentMethods.length > 1 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleRemovePaymentMethod(pm.method)
                              }
                              className="text-xs font-medium text-rose-600 hover:underline"
                            >
                              Remove method
                            </button>
                          ) : null}
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-payout-${pm.method}`}
                            className="mb-1 block text-xs text-slate-600"
                          >
                            Phone number
                          </label>
                          <Input
                            id={`edit-payout-${pm.method}`}
                            autoFocus
                            value={editingPhoneDraft}
                            onChange={(e) =>
                              setEditingPhoneDraft(e.target.value)
                            }
                            placeholder={`Phone number for ${pm.method}`}
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingMethod(null);
                              setPaymentsError(null);
                            }}
                            disabled={isSavingPayments}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleSaveEditedMethod(pm.method)}
                            disabled={isSavingPayments}
                          >
                            <Save className="h-3.5 w-3.5" aria-hidden="true" />
                            {isSavingPayments
                              ? "Saving..."
                              : "Save payment method"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {addingMethodOpen ? (
                <form
                  onSubmit={handleSaveNewMethod}
                  className="space-y-3 rounded-lg border border-brand/50 bg-brand-soft/20 p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-900">
                    Add new payment method
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="new-payment-method"
                        className="mb-1 block text-xs text-slate-600"
                      >
                        Method
                      </label>
                      <Select
                        value={newMethod}
                        onValueChange={(val) =>
                          setNewMethod(val as PaymentMethod)
                        }
                      >
                        <SelectTrigger id="new-payment-method">
                          <SelectValue placeholder="Choose method" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableMethods.map((method) => (
                            <SelectItem key={method} value={method}>
                              {PAYMENT_METHOD_LABELS[method]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label
                        htmlFor="new-payment-phone"
                        className="mb-1 block text-xs text-slate-600"
                      >
                        Phone number
                      </label>
                      <Input
                        id="new-payment-phone"
                        value={newMethodPhone}
                        onChange={(e) => setNewMethodPhone(e.target.value)}
                        placeholder="e.g. +225 07 58 31 44 19"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAddingMethodOpen(false);
                        setPaymentsError(null);
                      }}
                      disabled={isSavingPayments}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={isSavingPayments}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      {isSavingPayments ? "Saving..." : "Save payment method"}
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Assigned Learners ({teacher.assignedLearners.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Matched automatically with classes taught:{" "}
              <span className="font-mono font-medium text-slate-700">
                {teacher.classesTaught.join(", ")}
              </span>
            </p>
          </div>
        </div>

        {teacher.assignedLearners.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No learners currently match the classes taught by this teacher.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th scope="col" className="pb-2.5 font-medium">
                    Learner
                  </th>
                  <th scope="col" className="pb-2.5 font-medium">
                    Email
                  </th>
                  <th scope="col" className="pb-2.5 font-medium">
                    Level
                  </th>
                  <th scope="col" className="pb-2.5 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="pb-2.5 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacher.assignedLearners.map((learner) => (
                  <tr key={learner.id}>
                    <td className="py-3 font-medium">
                      <Link
                        href={`/learners/${learner.id}`}
                        className="text-slate-900 hover:text-brand hover:underline"
                      >
                        {learner.fullName}
                      </Link>
                    </td>
                    <td className="py-3 text-slate-500">{learner.email}</td>
                    <td className="py-3">
                      <LevelBadge level={learner.englishLevel} />
                    </td>
                    <td className="py-3 text-slate-700">{learner.planName}</td>
                    <td className="py-3">
                      <StatusBadge status={learner.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TeacherFormDrawer
        open={editOpen}
        onOpenChange={setEditOpen}
        teacher={teacher}
      />

      <Dialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove teacher?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-slate-700">
                {teacher.fullName}
              </span>{" "}
              from Dialektos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmRemoveOpen(false)}
              disabled={isStatusPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleRemoveTeacher}
              disabled={isStatusPending}
            >
              {isStatusPending ? "Removing..." : "Remove teacher"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
