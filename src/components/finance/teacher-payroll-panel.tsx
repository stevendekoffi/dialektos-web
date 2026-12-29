"use client";

import * as React from "react";
import { format, parseISO } from "date-fns";
import {
  Banknote,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Pencil,
  Save,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteFinanceOperationAction,
  recordTeacherPayoutAction,
  saveTeacherRatesAction,
} from "@/app/(staff)/finance/operations/actions";
import { RecordTeacherPayoutDialog } from "@/components/finance/record-teacher-payout-dialog";
import { LevelBadge } from "@/components/learners/level-badge";
import { TeacherSearchSelect } from "@/components/operations/teacher-search-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type {
  FinanceOperationEntry,
  PayrollTeacherSummary,
  TeacherPayrollData,
} from "@/lib/data/types";
import {
  DEFAULT_CHECKED_PAYROLL_TASKS,
  PAYROLL_TASK_ORDER,
} from "@/lib/domain/finance-ops";
import {
  ACTION_TASK_FILTER_LABELS,
  ACTION_TASK_SHORT_LABELS,
  CALL_SUBTYPE_LABELS,
  type ActionTaskType,
} from "@/lib/domain/operations";
import { formatFcfa } from "@/lib/domain/payment-methods";
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";
import type { FinanceOperationFilters } from "@/lib/validation/finance";

function formatMonthLabel(ym: string): string {
  try {
    return format(parseISO(`${ym}-01`), "MMMM yyyy");
  } catch {
    return ym;
  }
}

function buildDefaultCheckedMap(): Record<ActionTaskType, boolean> {
  return {
    live_session: DEFAULT_CHECKED_PAYROLL_TASKS.includes("live_session"),
    call: DEFAULT_CHECKED_PAYROLL_TASKS.includes("call"),
    workout: DEFAULT_CHECKED_PAYROLL_TASKS.includes("workout"),
    weekend_activity:
      DEFAULT_CHECKED_PAYROLL_TASKS.includes("weekend_activity"),
    unit_test: DEFAULT_CHECKED_PAYROLL_TASKS.includes("unit_test"),
  };
}

function buildRateStrings(
  rates: Record<ActionTaskType, number>
): Record<ActionTaskType, string> {
  return {
    live_session:
      rates.live_session > 0 ? String(rates.live_session) : "",
    call: rates.call > 0 ? String(rates.call) : "",
    workout: rates.workout > 0 ? String(rates.workout) : "",
    weekend_activity:
      rates.weekend_activity > 0 ? String(rates.weekend_activity) : "",
    unit_test: rates.unit_test > 0 ? String(rates.unit_test) : "",
  };
}

export interface TeacherPayrollPanelProps {
  data: TeacherPayrollData;
  filters: FinanceOperationFilters;
  years: string[];
  months: string[];
  canWrite: boolean;
  onEditPayout: (entry: FinanceOperationEntry) => void;
}

export function TeacherPayrollPanel({
  data,
  filters,
  years,
  months,
  canWrite,
  onEditPayout,
}: TeacherPayrollPanelProps) {
  const router = useRouter();
  const { updateParams } = useUpdateSearchParams();

  const selectedTeacher = data.selectedTeacher;
  const teacherKey = selectedTeacher?.id ?? "none";

  const [checkedTasks, setCheckedTasks] = React.useState<
    Record<ActionTaskType, boolean>
  >(() => buildDefaultCheckedMap());
  const [actionsMenuOpen, setActionsMenuOpen] = React.useState(false);
  const actionsMenuRef = React.useRef<HTMLDivElement>(null);

  const [rateInputs, setRateInputs] = React.useState<
    Record<ActionTaskType, string>
  >(() => buildRateStrings(data.rates));
  const [payoutDialogOpen, setPayoutDialogOpen] = React.useState(false);
  const [markingPendingEntry, setMarkingPendingEntry] =
    React.useState<FinanceOperationEntry | null>(null);
  const [deletingPendingId, setDeletingPendingId] = React.useState<
    string | null
  >(null);

  const [isSavingRates, startSaveRates] = React.useTransition();
  const [isQueuingPending, startQueuePending] = React.useTransition();

  const [prevSyncKey, setPrevSyncKey] = React.useState(
    `${teacherKey}:${JSON.stringify(data.rates)}`
  );
  const currentSyncKey = `${teacherKey}:${JSON.stringify(data.rates)}`;
  if (currentSyncKey !== prevSyncKey) {
    setPrevSyncKey(currentSyncKey);
    setRateInputs(buildRateStrings(data.rates));
  }

  React.useEffect(() => {
    if (!actionsMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        actionsMenuRef.current &&
        !actionsMenuRef.current.contains(e.target as Node)
      ) {
        setActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [actionsMenuOpen]);

  const handleTeacherChange = (nextTeacherId: string | null) => {
    updateParams(
      {
        teacherId: nextTeacherId ?? undefined,
      },
      { resetPage: false }
    );
  };

  const handleSelectYear = (value: string) => {
    if (value === "all") {
      updateParams({
        year: "all",
        month: "all",
        from: undefined,
        to: undefined,
      });
    } else {
      updateParams({
        year: value,
        month: "all",
        from: undefined,
        to: undefined,
      });
    }
  };

  const handleSelectMonth = (value: string) => {
    if (value === "all") {
      updateParams({
        month: "all",
        year: filters.year === "all" ? "all" : filters.to.slice(0, 4),
        from: undefined,
        to: undefined,
      });
    } else {
      updateParams({
        month: value,
        year: value.slice(0, 4),
        from: undefined,
        to: undefined,
      });
    }
  };

  const handleDateChange = (field: "from" | "to", value: string) => {
    if (!value) return;
    if (field === "from") {
      updateParams({
        from: value,
        to: filters.to,
        month: undefined,
        year: undefined,
      });
    } else {
      updateParams({
        from: filters.from,
        to: value,
        month: undefined,
        year: undefined,
      });
    }
  };

  const resetFilters = () => {
    router.push(
      selectedTeacher
        ? `/finance/operations/payroll?teacherId=${encodeURIComponent(selectedTeacher.id)}`
        : "/finance/operations/payroll"
    );
  };

  const numericRates: Record<ActionTaskType, number> = React.useMemo(() => {
    const out = {
      live_session: 0,
      call: 0,
      workout: 0,
      weekend_activity: 0,
      unit_test: 0,
    };
    for (const task of PAYROLL_TASK_ORDER) {
      const parsed = Number.parseInt(rateInputs[task] || "0", 10);
      out[task] = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    return out;
  }, [rateInputs]);

  const ratesDirty = PAYROLL_TASK_ORDER.some(
    (task) => numericRates[task] !== (data.rates[task] ?? 0)
  );

  const calculationRows = PAYROLL_TASK_ORDER.map((taskType) => {
    const checked = checkedTasks[taskType];
    const count = data.actionCounts[taskType] ?? 0;
    const rate = numericRates[taskType] ?? 0;
    const subtotal = checked ? count * rate : 0;
    return {
      taskType,
      label: ACTION_TASK_FILTER_LABELS[taskType],
      checked,
      count,
      rate,
      subtotal,
    };
  });

  const visibleCalculationRows = calculationRows.filter((r) => r.checked);
  const checkedTypeCount = visibleCalculationRows.length;

  const basePayoutFcfa = calculationRows.reduce(
    (sum, row) => sum + row.subtotal,
    0
  );
  const checkedActionCount = visibleCalculationRows.reduce(
    (sum, row) => sum + row.count,
    0
  );

  const visibleActions = React.useMemo(
    () => data.actions.filter((a) => checkedTasks[a.taskType]),
    [data.actions, checkedTasks]
  );

  const periodLabel =
    filters.month && filters.month !== "all"
      ? formatMonthLabel(filters.month)
      : filters.year === "all" && filters.month === "all"
        ? "All recorded dates"
        : `${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}`;

  const payoutPeriodCode =
    filters.month && filters.month !== "all"
      ? filters.month
      : filters.year === "all" && filters.month === "all"
        ? "all"
        : `${filters.from}..${filters.to}`;

  const noteParts = visibleCalculationRows
    .filter((r) => r.count > 0)
    .map((r) => `${r.count} ${r.label}`);
  const defaultPayoutNote =
    noteParts.length === 0
      ? `Payroll · ${periodLabel}`
      : `Payroll · ${periodLabel} · ${noteParts.join(", ")}`;

  const teacherById = React.useMemo(
    () => new Map(data.teachers.map((t) => [t.id, t])),
    [data.teachers]
  );

  const pendingTotalBaseFcfa = React.useMemo(
    () =>
      data.pendingPayouts.reduce(
        (sum, p) => sum + (p.basePayoutFcfa ?? p.amountFcfa),
        0
      ),
    [data.pendingPayouts]
  );

  const monthlyPayoutTotals = React.useMemo(() => {
    const grouped = new Map<
      string,
      {
        month: string;
        count: number;
        baseTotalFcfa: number;
        feesTotalFcfa: number;
        paidTotalFcfa: number;
      }
    >();
    for (const p of data.teacherPayouts) {
      const ym = p.entryDate.slice(0, 7);
      const current = grouped.get(ym) ?? {
        month: ym,
        count: 0,
        baseTotalFcfa: 0,
        feesTotalFcfa: 0,
        paidTotalFcfa: 0,
      };
      current.count += 1;
      current.baseTotalFcfa += p.basePayoutFcfa ?? p.amountFcfa;
      current.feesTotalFcfa += p.transactionFeesFcfa ?? 0;
      current.paidTotalFcfa += p.amountFcfa;
      grouped.set(ym, current);
    }
    return Array.from(grouped.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    );
  }, [data.teacherPayouts]);

  const handleSaveRates = () => {
    if (!selectedTeacher) return;
    startSaveRates(async () => {
      const res = await saveTeacherRatesAction({
        teacherId: selectedTeacher.id,
        rates: PAYROLL_TASK_ORDER.map((taskType) => ({
          taskType,
          rateFcfa: numericRates[taskType],
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Saved action rates for ${selectedTeacher.fullName}`);
      router.refresh();
    });
  };

  const handleSavePending = () => {
    if (!selectedTeacher || basePayoutFcfa <= 0) return;
    startQueuePending(async () => {
      const res = await recordTeacherPayoutAction({
        teacherId: selectedTeacher.id,
        teacherName: selectedTeacher.fullName,
        payoutPeriod: payoutPeriodCode,
        entryDate: getTodayIsoInParis(),
        basePayoutFcfa,
        totalPaidOutFcfa: basePayoutFcfa,
        payoutStatus: "pending",
        paymentMethod: selectedTeacher.paymentMethods[0]?.method ?? "",
        note: defaultPayoutNote,
        rates: PAYROLL_TASK_ORDER.map((taskType) => ({
          taskType,
          rateFcfa: numericRates[taskType],
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Queued pending payout for ${selectedTeacher.fullName}`);
      router.refresh();
    });
  };

  const handleDeletePending = async (entry: FinanceOperationEntry) => {
    setDeletingPendingId(entry.id);
    try {
      const res = await deleteFinanceOperationAction(entry.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed pending payout for ${entry.counterparty}`);
      router.refresh();
    } finally {
      setDeletingPendingId(null);
    }
  };

  const openMarkPendingPaid = (entry: FinanceOperationEntry) => {
    setMarkingPendingEntry(entry);
    setPayoutDialogOpen(true);
  };

  const openDirectRecordPaid = () => {
    setMarkingPendingEntry(null);
    setPayoutDialogOpen(true);
  };

  const dialogTeacher: PayrollTeacherSummary | null = markingPendingEntry
    ? (markingPendingEntry.teacherId
        ? teacherById.get(markingPendingEntry.teacherId)
        : null) ?? {
        id: markingPendingEntry.teacherId ?? "unknown",
        fullName: markingPendingEntry.counterparty || "Teacher",
        email: "",
        status: "active",
        paymentMethods: [],
      }
    : selectedTeacher;

  return (
    <div className="space-y-6">
      {/* Teacher Search & Period Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <label
              htmlFor="payroll-teacher"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Teacher
            </label>
            <TeacherSearchSelect
              id="payroll-teacher"
              value={selectedTeacher?.id ?? null}
              onValueChange={handleTeacherChange}
              teachers={data.teachers.map((t) => ({
                id: t.id,
                fullName:
                  t.status === "churn" ? `${t.fullName} (Churn)` : t.fullName,
              }))}
              placeholder="Search teacher by name..."
              emptyOptionLabel="Clear selection"
            />
          </div>

          <div>
            <label
              htmlFor="payroll-year"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Year
            </label>
            <Select
              value={filters.year ?? "custom"}
              onValueChange={handleSelectYear}
            >
              <SelectTrigger id="payroll-year">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All years</SelectItem>
                {years.map((yr) => (
                  <SelectItem key={yr} value={yr}>
                    {yr}
                  </SelectItem>
                ))}
                {!filters.year ? (
                  <SelectItem value="custom">Custom range</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="payroll-month"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Month
            </label>
            <Select
              value={filters.month ?? "custom"}
              onValueChange={handleSelectMonth}
            >
              <SelectTrigger id="payroll-month">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {filters.year === "all"
                    ? "All months (all time)"
                    : `Full Year (${filters.year ?? filters.to.slice(0, 4)})`}
                </SelectItem>
                {months.map((ym) => (
                  <SelectItem key={ym} value={ym}>
                    {formatMonthLabel(ym)}
                  </SelectItem>
                ))}
                {!filters.month ? (
                  <SelectItem value="custom">Custom range</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="payroll-from"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              From
            </label>
            <AppDateInput
              id="payroll-from"
              value={filters.from}
              onChange={(val) => handleDateChange("from", val)}
            />
          </div>

          <div>
            <label
              htmlFor="payroll-to"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              To
            </label>
            <div className="flex items-center gap-1.5">
              <AppDateInput
                id="payroll-to"
                value={filters.to}
                onChange={(val) => handleDateChange("to", val)}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Reset payroll filters"
                onClick={resetFilters}
                className="h-9 px-2 text-slate-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {!selectedTeacher ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-card">
          <EmptyState
            icon={<Calculator className="h-6 w-6 text-slate-400" />}
            title="Select a teacher to compute payroll"
            description="Search and pick a teacher above to load their logged actions from Actions Report, apply their saved per-action rates, and queue or record payouts."
          />
        </div>
      ) : (
        <>
          {/* Selected teacher info & payout channels */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {selectedTeacher.fullName}
                  </h2>
                  <Badge
                    variant={
                      selectedTeacher.status === "active"
                        ? "success"
                        : "danger"
                    }
                  >
                    {selectedTeacher.status === "active" ? "Active" : "Churn"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">{selectedTeacher.email}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedTeacher.paymentMethods.length > 0 ? (
                selectedTeacher.paymentMethods.map((pm, idx) => (
                  <span
                    key={`${pm.method}-${pm.phoneNumber}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                  >
                    <Wallet
                      className="h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{pm.method}</span>
                    {pm.phoneNumber ? (
                      <span className="font-mono text-[11px] text-slate-500">
                        {pm.phoneNumber}
                      </span>
                    ) : null}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">
                  No payout methods saved on teacher profile
                </span>
              )}
            </div>
          </div>

          {/* Actions & Inline Rates Calculator */}
          <section className="overflow-visible rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Actions &amp; Per-Action Rates ({periodLabel})
                </h3>
                <p className="text-xs text-slate-500">
                  Counts come exclusively from Operations (Actions Report). Use
                  Included actions to display only paid actions for this
                  teacher.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Multi-select Checklist Dropdown for Paid Actions */}
                <div ref={actionsMenuRef} className="relative">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={actionsMenuOpen}
                    onClick={() => setActionsMenuOpen((prev) => !prev)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <span>Included actions ({checkedTypeCount})</span>
                    <ChevronDown
                      className="h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                  </button>

                  {actionsMenuOpen ? (
                    <div
                      role="menu"
                      aria-label="Select paid actions to display"
                      className="absolute right-0 top-full z-40 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-popover"
                    >
                      <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Paid Action Types
                      </p>
                      {PAYROLL_TASK_ORDER.map((taskType) => {
                        const isChecked = checkedTasks[taskType];
                        const count = data.actionCounts[taskType] ?? 0;
                        return (
                          <button
                            key={taskType}
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={isChecked}
                            onClick={() =>
                              setCheckedTasks((prev) => ({
                                ...prev,
                                [taskType]: !prev[taskType],
                              }))
                            }
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-slate-100",
                              isChecked
                                ? "font-medium text-slate-900"
                                : "text-slate-600"
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                                  isChecked
                                    ? "border-brand bg-brand text-white"
                                    : "border-slate-300 bg-white text-transparent"
                                )}
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                              <span>{ACTION_TASK_FILTER_LABELS[taskType]}</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {canWrite ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSavingRates || !ratesDirty}
                    onClick={handleSaveRates}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {isSavingRates ? "Saving..." : "Save rates"}
                  </Button>
                ) : null}
              </div>
            </div>

            {visibleCalculationRows.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No action types selected. Use{" "}
                <span className="font-semibold text-slate-700">
                  Included actions
                </span>{" "}
                above to choose the actions paid to {selectedTeacher.fullName}.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleCalculationRows.map((row) => (
                  <div
                    key={row.taskType}
                    className="grid grid-cols-1 items-center gap-3 bg-white px-4 py-2.5 sm:grid-cols-[minmax(170px,1.2fr)_165px_100px_130px]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
                      <span className="text-sm font-medium text-slate-900">
                        {row.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`rate-${row.taskType}`}
                        className="text-xs text-slate-500 sm:sr-only"
                      >
                        {row.label} rate (FCFA)
                      </label>
                      <Input
                        id={`rate-${row.taskType}`}
                        type="number"
                        min={0}
                        max={50000000}
                        step={1}
                        disabled={!canWrite}
                        value={rateInputs[row.taskType]}
                        onChange={(e) =>
                          setRateInputs((prev) => ({
                            ...prev,
                            [row.taskType]: e.target.value,
                          }))
                        }
                        aria-label={`${row.label} rate (FCFA)`}
                        className="h-8 font-mono text-xs"
                        placeholder="Rate FCFA"
                      />
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        FCFA
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs sm:justify-end">
                      <span className="text-slate-400 sm:hidden">Logged:</span>
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 font-mono text-xs font-medium",
                          row.count > 0
                            ? "bg-brand-soft text-brand"
                            : "bg-slate-100 text-slate-500"
                        )}
                      >
                        × {row.count}
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end">
                      <span className="text-xs text-slate-400 sm:hidden">
                        Subtotal:
                      </span>
                      <span
                        className={cn(
                          "font-mono text-sm font-semibold",
                          row.subtotal > 0 ? "text-slate-900" : "text-slate-400"
                        )}
                      >
                        {formatFcfa(row.subtotal)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">
                  {checkedActionCount}
                </span>{" "}
                checked action{checkedActionCount === 1 ? "" : "s"} in period
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <div className="mr-1 text-right">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Base payout (calculated)
                  </p>
                  <p
                    data-testid="base-payout-total"
                    className="font-mono text-xl font-bold text-slate-900"
                  >
                    {formatFcfa(basePayoutFcfa)}
                  </p>
                </div>

                {canWrite ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={basePayoutFcfa <= 0 || isQueuingPending}
                      onClick={handleSavePending}
                    >
                      <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      {isQueuingPending ? "Saving..." : "Save Pending"}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={basePayoutFcfa <= 0}
                      onClick={openDirectRecordPaid}
                    >
                      <Banknote className="h-4 w-4" aria-hidden="true" />
                      Record as Paid
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Pending Payouts Queue — Ready to Pay across all teachers */}
      {data.pendingPayouts.length > 0 ? (
        <section className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/60 px-4 py-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Pending Payouts — Ready to Pay ({data.pendingPayouts.length})
                </h3>
                <p className="text-xs text-slate-600">
                  Queued calculations do not affect Finance expenses or Net
                  Cashflow until marked Paid.
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
                Total Base Due
              </p>
              <p className="font-mono text-base font-bold text-slate-900">
                {formatFcfa(pendingTotalBaseFcfa)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Teacher</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Payout Numbers</TableHead>
                  <TableHead className="text-right">Base Payout</TableHead>
                  <TableHead>Note</TableHead>
                  {canWrite ? (
                    <TableHead className="w-[156px] text-right">
                      Actions
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.pendingPayouts.map((entry) => {
                  const teacherInfo = entry.teacherId
                    ? teacherById.get(entry.teacherId)
                    : undefined;
                  const baseAmount = entry.basePayoutFcfa ?? entry.amountFcfa;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{entry.counterparty || "—"}</span>
                          <Badge variant="warning">Pending</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-slate-700">
                        {entry.payoutPeriod || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {teacherInfo && teacherInfo.paymentMethods.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {teacherInfo.paymentMethods.map((pm, idx) => (
                              <span
                                key={`${pm.method}-${pm.phoneNumber}-${idx}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px]"
                              >
                                <span className="font-semibold">{pm.method}</span>
                                {pm.phoneNumber ? (
                                  <span className="font-mono text-slate-500">
                                    {pm.phoneNumber}
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </div>
                        ) : (
                          entry.paymentMethod || "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm font-semibold text-slate-900">
                        {formatFcfa(baseAmount)}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs text-slate-500">
                        {entry.note || "—"}
                      </TableCell>
                      {canWrite ? (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => openMarkPendingPaid(entry)}
                            >
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Mark Paid
                            </Button>
                            <button
                              type="button"
                              aria-label={`Remove pending payout for ${entry.counterparty}`}
                              disabled={deletingPendingId === entry.id}
                              onClick={() => void handleDeletePending(entry)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}

      {selectedTeacher ? (
        <>
          {/* Paid Payout History & Monthly Totals */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <CalendarDays
                  className="h-4 w-4 text-slate-500"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-slate-900">
                  Monthly Paid Payouts &amp; Fee Reconciliation
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                {data.teacherPayouts.length} paid payout
                {data.teacherPayouts.length === 1 ? "" : "s"}
              </span>
            </div>

            {monthlyPayoutTotals.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {monthlyPayoutTotals.map((m) => (
                  <div
                    key={m.month}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {formatMonthLabel(m.month)}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {m.count} payout{m.count === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                      {formatFcfa(m.paidTotalFcfa)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Base {formatFcfa(m.baseTotalFcfa)} · Fees{" "}
                      <span className="font-medium text-amber-700">
                        {formatFcfa(m.feesTotalFcfa)}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            {data.teacherPayouts.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No paid payouts recorded yet for {selectedTeacher.fullName}.
                Save as{" "}
                <span className="font-semibold text-slate-700">Pending</span>{" "}
                above or click{" "}
                <span className="font-semibold text-slate-700">
                  Record as Paid
                </span>{" "}
                to log a payment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Paid Date</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead className="text-right">Base Payout</TableHead>
                      <TableHead className="text-right">
                        Transaction Fees
                      </TableHead>
                      <TableHead className="text-right">
                        Total Paid Out
                      </TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Note</TableHead>
                      {canWrite ? (
                        <TableHead className="w-[64px] text-right">
                          Edit
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.teacherPayouts.map((entry) => {
                      const base = entry.basePayoutFcfa ?? entry.amountFcfa;
                      const fees = entry.transactionFeesFcfa ?? 0;
                      return (
                        <TableRow key={entry.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                            {formatAppDate(entry.entryDate)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-slate-700">
                            {entry.payoutPeriod || "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-slate-700">
                            {formatFcfa(base)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-medium text-amber-700">
                            {fees > 0 ? `+${formatFcfa(fees)}` : formatFcfa(0)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-semibold text-rose-700">
                            {formatFcfa(entry.amountFcfa)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {entry.paymentMethod || "—"}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate text-xs text-slate-500">
                            {entry.note || "—"}
                          </TableCell>
                          {canWrite ? (
                            <TableCell className="text-right">
                              <button
                                type="button"
                                aria-label={`Edit payout ${formatAppDate(entry.entryDate)}`}
                                onClick={() => onEditPayout(entry)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                              >
                                <Pencil
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          {/* Audited Logged Actions */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Included Actions ({visibleActions.length})
              </h3>
              <span className="text-xs text-slate-500">
                Filtered by Included actions above
              </span>
            </div>

            {visibleActions.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No logged actions matching the selected action types for{" "}
                {selectedTeacher.fullName} in this period.
              </div>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Date</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Participant</TableHead>
                      <TableHead>CEFR</TableHead>
                      <TableHead>Topic</TableHead>
                      <TableHead className="text-right">Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleActions.map((act) => (
                      <TableRow key={act.id}>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                          {formatAppDate(act.actionDate)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-slate-800">
                          {ACTION_TASK_SHORT_LABELS[act.taskType]}
                          {act.callSubtype
                            ? ` · ${CALL_SUBTYPE_LABELS[act.callSubtype]}`
                            : ""}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-900">
                          {act.participantLabel}
                        </TableCell>
                        <TableCell>
                          {act.cefrLevel ? (
                            <LevelBadge level={act.cefrLevel} />
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[240px] truncate text-xs text-slate-500">
                          {act.topicComment || "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-mono text-xs text-slate-700">
                          {act.totalScore != null && act.maxScore != null
                            ? `${act.totalScore} / ${act.maxScore}`
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {dialogTeacher ? (
        <RecordTeacherPayoutDialog
          open={payoutDialogOpen}
          onOpenChange={setPayoutDialogOpen}
          teacher={dialogTeacher}
          payoutPeriod={payoutPeriodCode}
          basePayoutFcfa={basePayoutFcfa}
          defaultNote={defaultPayoutNote}
          ratesToSave={PAYROLL_TASK_ORDER.map((taskType) => ({
            taskType,
            rateFcfa: numericRates[taskType],
          }))}
          pendingEntry={markingPendingEntry}
        />
      ) : null}
    </div>
  );
}
