"use client";

import * as React from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  Calendar,
  CalendarClock,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Clock,
  Minus,
  Pencil,
  ReceiptText,
  RefreshCw,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import {
  EditTransactionDialog,
  type EditableTransaction,
} from "@/components/learners/edit-transaction-dialog";
import { RecordCompletionDialog } from "@/components/learners/record-completion-dialog";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatAppDate } from "@/lib/domain/renewal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type {
  FinanceSummary,
  Plan,
  ScheduledRenewalItem,
} from "@/lib/data/types";
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildPaymentReminderDraft,
} from "@/lib/email/learner-mail";
import { cn } from "@/lib/utils";
import type { FinanceFilters, FinanceTypeFilter } from "@/lib/validation/finance";

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

function formatMonthLabel(ym: string): string {
  try {
    return format(parseISO(`${ym}-01`), "MMMM yyyy");
  } catch {
    return ym;
  }
}

export interface FinanceWorkspaceProps {
  summary: FinanceSummary;
  filters: FinanceFilters;
  availableMonths: string[];
  plans: Plan[];
  canEditTransactions?: boolean;
  canAccessFinOps?: boolean;
}

export function FinanceWorkspace({
  summary,
  filters,
  availableMonths,
  plans,
  canEditTransactions = true,
  canAccessFinOps = false,
}: FinanceWorkspaceProps) {
  const { updateParams } = useUpdateSearchParams();
  const [completingItem, setCompletingItem] =
    React.useState<ScheduledRenewalItem | null>(null);
  const [completionDialogOpen, setCompletionDialogOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<EditableTransaction | null>(
    null
  );
  const [showCashflow, setShowCashflow] = React.useState(false);

  const maxMonthlyRevenue = Math.max(
    1,
    ...summary.monthlyTrend.map((point) => point.totalRevenue)
  );

  const handleSelectMonth = (value: string) => {
    if (value === "all") {
      updateParams({ month: "all", from: undefined, to: undefined });
    } else {
      updateParams({ month: value, from: undefined, to: undefined });
    }
  };

  const handleDateChange = (field: "from" | "to", value: string) => {
    if (!value) return;
    if (field === "from") {
      updateParams({ from: value, to: filters.to, month: undefined });
    } else {
      updateParams({ from: filters.from, to: value, month: undefined });
    }
  };

  const handleOpenCompletion = (item: ScheduledRenewalItem) => {
    setCompletingItem(item);
    setCompletionDialogOpen(true);
  };

  const handleSendReminder = (item: ScheduledRenewalItem) => {
    const draft = buildPaymentReminderDraft({
      fullName: item.learnerName,
      email: item.learnerEmail,
      planName: item.planName,
      renewalDate: item.renewalDate,
      nextPaymentDate: item.renewalDate,
      nextPaymentType: item.itemType,
      pendingCompletionFcfa:
        item.itemType === "completion" ? item.amountFcfa : 0,
      daysLeft: item.daysLeft,
    });
    const mailtoUrl = buildMailtoUrl(draft);
    const gmailUrl = buildGmailComposeUrl(draft);
    window.location.href = mailtoUrl;
    toast.success(`Payment reminder drafted for ${item.learnerName}`, {
      action: {
        label: "Open in Gmail",
        onClick: () => {
          window.open(gmailUrl, "_blank", "noopener,noreferrer");
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance"
        description={`Revenue tracking (${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}) across enrollments, renewals, installment completions, and overdue unpaid accounts in FCFA.`}
        actions={
          canAccessFinOps ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <ReceiptText
                    className="h-4 w-4 text-slate-500"
                    aria-hidden="true"
                  />
                  Finance Operations
                  <ChevronDown
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href="/finance/operations" className="flex items-center gap-2">
                    <ReceiptText
                      className="h-4 w-4 text-slate-500"
                      aria-hidden="true"
                    />
                    <span>Income &amp; Expenses</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    href="/finance/operations/payroll"
                    className="flex items-center gap-2"
                  >
                    <Calculator
                      className="h-4 w-4 text-brand"
                      aria-hidden="true"
                    />
                    <span>Teacher Payroll</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : undefined
        }
      />

      {/* Period & Breakdown Filters */}
      <section
        aria-label="Finance period filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="finance-month"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Month
            </label>
            <Select
              value={filters.month ?? "custom"}
              onValueChange={(val) => {
                if (val !== "custom") handleSelectMonth(val);
              }}
            >
              <SelectTrigger id="finance-month">
                <SelectValue placeholder="Custom range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  Full Year ({filters.to.slice(0, 4)})
                </SelectItem>
                {availableMonths.map((ym) => (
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
              htmlFor="finance-from"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              From date
            </label>
            <AppDateInput
              id="finance-from"
              value={filters.from}
              onChange={(iso) => handleDateChange("from", iso)}
            />
          </div>

          <div>
            <label
              htmlFor="finance-to"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              To date
            </label>
            <AppDateInput
              id="finance-to"
              value={filters.to}
              onChange={(iso) => handleDateChange("to", iso)}
            />
          </div>

          <div>
            <label
              htmlFor="finance-type"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Transaction type
            </label>
            <Select
              value={filters.type}
              onValueChange={(val) =>
                updateParams({
                  type: val === "all" ? undefined : (val as FinanceTypeFilter),
                })
              }
            >
              <SelectTrigger id="finance-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All transactions</SelectItem>
                <SelectItem value="enrollment">New enrollments</SelectItem>
                <SelectItem value="renewal">Renewals</SelectItem>
                <SelectItem value="completion">Completions</SelectItem>
                <SelectItem value="other_income">Other income</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="finance-plan"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Subscription plan
            </label>
            <Select
              value={filters.plan ?? "all"}
              onValueChange={(val) =>
                updateParams({ plan: val === "all" ? undefined : val })
              }
            >
              <SelectTrigger id="finance-plan">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All plans</SelectItem>
                {plans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.slug}>
                    {plan.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>
              Showing period{" "}
              <strong className="font-mono text-slate-700">{filters.from}</strong>{" "}
              to{" "}
              <strong className="font-mono text-slate-700">{filters.to}</strong> (
              {summary.transactions.length}{" "}
              {summary.transactions.length === 1 ? "transaction" : "transactions"})
            </span>
          </p>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100">
            <input
              type="checkbox"
              checked={showCashflow}
              onChange={(e) => setShowCashflow(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-brand focus:ring-brand"
            />
            <span>Show expenses &amp; net cashflow</span>
          </label>
        </div>
      </section>

      {/* KPI Cards — Due Completions replaces Avg. Transaction */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Collected Revenue
            </p>
            <Wallet className="h-4 w-4 text-brand" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900">
            {formatFcfa(summary.totalRevenue)}
          </p>
          {summary.otherIncomeRevenue > 0 ? (
            <p className="mt-1 text-[11px] text-slate-500">
              Incl.{" "}
              <span className="font-mono font-medium text-slate-700">
                {formatFcfa(summary.otherIncomeRevenue)}
              </span>{" "}
              other income
            </p>
          ) : null}
          <div className="mt-2 flex items-center gap-1 text-xs">
            {summary.revenueChangePct === null ? (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                No prior baseline
              </span>
            ) : summary.revenueChangePct >= 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />+
                {summary.revenueChangePct}% vs prev.
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                {summary.revenueChangePct}% vs prev.
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              New Enrollments
            </p>
            <UserPlus className="h-4 w-4 text-brand" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900">
            {formatFcfa(summary.enrollmentRevenue)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {summary.enrollmentCount}{" "}
            {summary.enrollmentCount === 1 ? "learner" : "learners"} enrolled
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Paid Renewals
            </p>
            <RefreshCw className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900">
            {formatFcfa(summary.renewalRevenue + summary.completionRevenue)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {summary.renewalCount} renewals • {summary.completionCount}{" "}
            completions
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-amber-800">
              Due Completions
            </p>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-amber-900">
            {formatFcfa(summary.dueCompletionsRevenue)}
          </p>
          <p className="mt-2 text-xs text-amber-700">
            {summary.dueCompletionsCount}{" "}
            {summary.dueCompletionsCount === 1 ? "learner" : "learners"} to
            settle
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">Due Renewals</p>
            <CalendarClock
              className="h-4 w-4 text-brand"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900">
            {formatFcfa(summary.scheduledRenewalsRevenue)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {summary.scheduledRenewals.length}{" "}
            {summary.scheduledRenewals.length === 1 ? "learner" : "learners"}{" "}
            due this period
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-rose-700">
              Expired (Unpaid)
            </p>
            <AlertCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-rose-900">
            {formatFcfa(summary.expiredUnpaidRevenue)}
          </p>
          <p className="mt-2 text-xs text-rose-700">
            {summary.expiredUnpaid.length}{" "}
            {summary.expiredUnpaid.length === 1 ? "item" : "items"} overdue
          </p>
        </div>
      </div>

      {showCashflow ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs shadow-card">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div>
              <span className="text-slate-500">Other Income: </span>
              <span className="font-mono font-semibold text-emerald-700">
                +{formatFcfa(summary.otherIncomeRevenue)}
              </span>
              <span className="ml-1 text-slate-400">
                ({summary.otherIncomeCount})
              </span>
            </div>
            <div>
              <span className="text-slate-500">Tracked Expenses: </span>
              <span className="font-mono font-semibold text-rose-700">
                -{formatFcfa(summary.expenseTotalFcfa)}
              </span>
              <span className="ml-1 text-slate-400">
                ({summary.expenseCount})
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="font-medium text-slate-600">
              Net Cashflow (Collected − Expenses):
            </span>
            <span
              className={cn(
                "font-mono text-sm font-bold",
                summary.netCashflowFcfa >= 0
                  ? "text-emerald-700"
                  : "text-rose-700"
              )}
            >
              {summary.netCashflowFcfa >= 0 ? "+" : ""}
              {formatFcfa(summary.netCashflowFcfa)}
            </span>
          </div>
        </div>
      ) : null}

      {/* Scheduled Renewals and Completions + Expired Unpaid Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Scheduled Renewals and Completions (
                {summary.scheduledAndCompletions.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upcoming renewals and 2nd installment balances due in this
                period.
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-brand">
              {formatFcfa(summary.scheduledAndCompletionsRevenue)}
            </span>
          </div>

          {summary.scheduledAndCompletions.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No upcoming renewals or installment completions due in this
              period.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Learner
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Due
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Expected
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.scheduledAndCompletions.map((item) => (
                    <tr
                      key={`${item.itemType}-${item.learnerId}-${item.renewalDate}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/learners/${item.learnerId}`}
                          className="font-medium text-slate-900 hover:text-brand hover:underline"
                        >
                          {item.learnerName}
                        </Link>
                        <p className="text-[11px] text-slate-500">
                          {item.planName} • {formatAppDate(item.renewalDate)}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            item.itemType === "completion"
                              ? "warning"
                              : "neutral"
                          }
                        >
                          {item.itemType === "completion"
                            ? "Completion"
                            : "Renewal"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <RenewalBadge daysLeft={item.daysLeft} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {formatFcfa(item.amountFcfa)}
                          </span>
                          {item.itemType === "completion" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenCompletion(item)}
                              className="h-7 px-2 text-[11px]"
                            >
                              <CheckCircle2
                                className="h-3 w-3 text-emerald-600"
                                aria-hidden="true"
                              />
                              Settle
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-rose-200 bg-white shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-rose-200 bg-rose-50/40 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-rose-950">
                Expired — Payment Overdue ({summary.expiredUnpaid.length})
              </h2>
              <p className="mt-0.5 text-xs text-rose-700">
                Overdue renewals and 2nd installments in this period that have
                not been paid yet.
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-rose-700">
              {formatFcfa(summary.expiredUnpaidRevenue)}
            </span>
          </div>

          {summary.expiredUnpaid.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No overdue unpaid renewals or completions in this period.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-rose-100 bg-rose-50/60 text-rose-800">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Learner
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Overdue
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Amount Due
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100/70">
                  {summary.expiredUnpaid.map((item) => (
                    <tr
                      key={`overdue-${item.itemType}-${item.learnerId}-${item.renewalDate}`}
                      className="hover:bg-rose-50/30"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/learners/${item.learnerId}`}
                          className="font-medium text-slate-900 hover:text-brand hover:underline"
                        >
                          {item.learnerName}
                        </Link>
                        <p className="text-[11px] text-slate-500">
                          {item.itemType === "completion"
                            ? "Completion"
                            : "Renewal"}{" "}
                          • {item.planName} • Due {formatAppDate(item.renewalDate)}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <RenewalBadge daysLeft={item.daysLeft} />
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-rose-800">
                        {formatFcfa(item.amountFcfa)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.itemType === "completion" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenCompletion(item)}
                              className="h-7 px-2 text-[11px]"
                            >
                              Settle
                            </Button>
                          ) : null}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSendReminder(item)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <BellRing
                              className="h-3 w-3 text-rose-600"
                              aria-hidden="true"
                            />
                            Remind
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Monthly Trend + Plan Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Revenue Trend ({filters.to.slice(0, 4)})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any month bar to inspect its enrollments, renewals,
                completions, and unpaid accounts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand" />
                Enrollments
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Renewals &amp; Completions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
                Other Income
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-12 items-end gap-2 sm:gap-3">
            {summary.monthlyTrend.map((point) => {
              const totalPct = Math.round(
                (point.totalRevenue / maxMonthlyRevenue) * 100
              );
              const isSelectedMonth = filters.month === point.month;

              const otherPct =
                point.totalRevenue > 0
                  ? Math.round(
                      ((point.otherIncomeRevenue ?? 0) / point.totalRevenue) * 100
                    )
                  : 0;
              const enrollShare =
                point.totalRevenue > 0
                  ? Math.round(
                      (point.enrollmentRevenue / point.totalRevenue) * 100
                    )
                  : 0;
              const renewShare = Math.max(0, 100 - enrollShare - otherPct);

              return (
                <button
                  key={point.month}
                  type="button"
                  onClick={() => handleSelectMonth(point.month)}
                  aria-label={`${formatMonthLabel(point.month)}: ${formatFcfa(point.totalRevenue)}`}
                  className="group flex flex-col items-center gap-2 focus:outline-none"
                >
                  <span className="hidden font-mono text-[10px] text-slate-400 group-hover:text-slate-800 sm:block">
                    {point.totalRevenue > 0
                      ? `${Math.round(point.totalRevenue / 1000)}k`
                      : "0"}
                  </span>
                  <div
                    className={cn(
                      "flex h-36 w-full items-end overflow-hidden rounded-md bg-slate-100 p-0.5 transition-all",
                      isSelectedMonth && "ring-2 ring-brand ring-offset-2"
                    )}
                  >
                    <div
                      className="flex w-full flex-col justify-end overflow-hidden rounded-sm transition-all"
                      style={{
                        height: `${point.totalRevenue > 0 ? Math.max(8, totalPct) : 0}%`,
                      }}
                    >
                      {otherPct > 0 ? (
                        <div
                          className="w-full bg-violet-500"
                          style={{ height: `${otherPct}%` }}
                        />
                      ) : null}
                      <div
                        className="w-full bg-emerald-500"
                        style={{ height: `${renewShare}%` }}
                      />
                      <div
                        className="w-full bg-brand"
                        style={{ height: `${enrollShare}%` }}
                      />
                    </div>
                  </div>
                  <span
                    className={cn(
                      "text-[11px] font-medium",
                      isSelectedMonth
                        ? "font-semibold text-brand"
                        : "text-slate-500 group-hover:text-slate-900"
                    )}
                  >
                    {point.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">
            Revenue by Plan
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Collected breakdown for the selected period.
          </p>

          <div className="mt-5 space-y-4">
            {summary.planBreakdown.map((item) => {
              const pct =
                summary.totalRevenue > 0
                  ? Math.round((item.revenue / summary.totalRevenue) * 100)
                  : 0;
              return (
                <div key={item.planId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {item.planName}{" "}
                      <span className="text-slate-400">({item.count})</span>
                    </span>
                    <span className="font-mono font-medium text-slate-700">
                      {formatFcfa(item.revenue)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Transactions Ledger */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Collected Transactions ({summary.transactions.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every enrollment, installment completion, and subscription renewal
            collected in this period.
          </p>
        </div>

        {summary.transactions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No collected transactions recorded during this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Learner / Source
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Duration
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Amount
                  </th>
                  {canEditTransactions ? (
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Edit
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      {formatAppDate(tx.date)}
                    </td>
                    <td className="px-5 py-3">
                      {tx.kind === "other_income" ? (
                        <div>
                          <p className="font-medium text-slate-900">
                            {tx.counterparty || tx.category || "Other Income"}
                          </p>
                          {tx.note ? (
                            <p className="text-xs text-slate-500">{tx.note}</p>
                          ) : null}
                        </div>
                      ) : (
                        <>
                          <Link
                            href={`/learners/${tx.learnerId}`}
                            className="font-medium text-slate-900 hover:text-brand hover:underline"
                          >
                            {tx.learnerName}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {tx.learnerEmail}
                          </p>
                        </>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          tx.kind === "enrollment"
                            ? "neutral"
                            : tx.kind === "completion"
                              ? "warning"
                              : tx.kind === "other_income"
                                ? "violet"
                                : "success"
                        }
                      >
                        {tx.kind === "enrollment"
                          ? "Enrollment"
                          : tx.kind === "completion"
                            ? "Completion"
                            : tx.kind === "other_income"
                              ? "Other Income"
                              : "Renewal"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-700">
                      {tx.planName}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">
                      {tx.kind === "other_income"
                        ? tx.paymentMethod || "—"
                        : `${tx.billingDays} days`}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900">
                      {formatFcfa(tx.amountFcfa)}
                    </td>
                    {canEditTransactions ? (
                      <td className="px-5 py-3 text-right">
                        {tx.kind === "other_income" ? (
                          <Link
                            href="/finance/operations"
                            aria-label={`Manage ${tx.category ?? "income"} in Finance Operations`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        ) : (() => {
                          const subscriptionKind = tx.kind;
                          return (
                            <button
                              type="button"
                              aria-label={`Edit transaction for ${tx.learnerName}`}
                              onClick={() =>
                                setEditingTx({
                                  subscriptionId: tx.id,
                                  learnerId: tx.learnerId,
                                  learnerName: tx.learnerName,
                                  planId: tx.planId,
                                  cefrLevel: tx.cefrLevel ?? null,
                                  kind: subscriptionKind,
                                  startDate: tx.date,
                                  renewalDate: tx.renewalDate,
                                  paidAmountFcfa: tx.amountFcfa,
                                  remainingAmountFcfa:
                                    tx.remainingAmountFcfa ?? 0,
                                  secondPaymentDueDate:
                                    tx.secondPaymentDueDate ?? null,
                                  discountType: tx.discountType,
                                  discountValue: tx.discountValue,
                                  note: tx.note,
                                })
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          );
                        })()}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <RecordCompletionDialog
        open={completionDialogOpen}
        onOpenChange={setCompletionDialogOpen}
        learner={
          completingItem
            ? {
                id: completingItem.learnerId,
                fullName: completingItem.learnerName,
                email: completingItem.learnerEmail,
                planName: completingItem.planName,
                pendingCompletionFcfa: completingItem.amountFcfa,
                pendingCompletionDueDate: completingItem.renewalDate,
              }
            : null
        }
      />

      <EditTransactionDialog
        open={Boolean(editingTx)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditingTx(null);
        }}
        transaction={editingTx}
        plans={plans}
      />
    </div>
  );
}
