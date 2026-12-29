"use client";

import * as React from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Calculator,
  ChevronsUpDown,
  Download,
  Minus,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteFinanceOperationAction } from "@/app/(staff)/finance/operations/actions";
import { FinanceOperationDialog } from "@/components/finance/finance-operation-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import type { PageSize } from "@/lib/validation/filters";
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
  FinanceOperationsListResult,
} from "@/lib/data/types";
import type { FinanceOperationFlow } from "@/lib/domain/finance-ops";
import { formatFcfa } from "@/lib/domain/payment-methods";
import { formatAppDate } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";
import {
  buildFinanceOperationsQueryString,
  type FinanceOperationFilters,
  type FinanceOpsSortField,
} from "@/lib/validation/finance";

function formatMonthLabel(ym: string): string {
  try {
    return format(parseISO(`${ym}-01`), "MMMM yyyy");
  } catch {
    return ym;
  }
}

export interface FinanceOperationsWorkspaceProps {
  result: FinanceOperationsListResult;
  filters: FinanceOperationFilters;
  years: string[];
  months: string[];
  canWrite: boolean;
  canExport: boolean;
  canViewDashboard: boolean;
}

const SORTABLE_COLUMNS: ReadonlyArray<{
  key: FinanceOpsSortField;
  label: string;
  alignRight?: boolean;
}> = [
  { key: "entry_date", label: "Date" },
  { key: "flow", label: "Type" },
  { key: "category", label: "Category" },
  { key: "counterparty", label: "Client / Vendor" },
  { key: "amount", label: "Amount", alignRight: true },
];

export function FinanceOperationsWorkspace({
  result,
  filters,
  years,
  months,
  canWrite,
  canExport,
  canViewDashboard,
}: FinanceOperationsWorkspaceProps) {
  const router = useRouter();
  const { updateParams } = useUpdateSearchParams();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogFlow, setDialogFlow] =
    React.useState<FinanceOperationFlow>("income");
  const [editingEntry, setEditingEntry] =
    React.useState<FinanceOperationEntry | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const [searchValue, setSearchValue] = React.useState(filters.q);
  const [prevPropQ, setPrevPropQ] = React.useState(filters.q);
  if (filters.q !== prevPropQ) {
    setPrevPropQ(filters.q);
    setSearchValue(filters.q);
  }

  React.useEffect(() => {
    const trimmed = searchValue.trim();
    if (trimmed === filters.q) return;
    const timer = window.setTimeout(() => {
      updateParams({ q: trimmed || undefined }, { replace: true });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchValue, filters.q, updateParams]);

  const exportHref = `/api/finance/operations/export${buildFinanceOperationsQueryString({
    year: filters.year,
    month: filters.month,
    from: filters.from,
    to: filters.to,
    flow: filters.flow,
    category: filters.category,
    q: filters.q,
    sortField: filters.sortField,
    sortDir: filters.sortDir,
  })}`;

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const response = await fetch(exportHref, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Export failed");

      const arrayBuffer = await response.arrayBuffer();
      const blob = new Blob([arrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ??
        `dialektos-finance-operations-${new Date().toISOString().slice(0, 10)}.xlsx`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      toast.success(`Exported Finance Operations (${filename})`);
    } catch {
      toast.error("Unable to export Finance Operations right now.");
    } finally {
      setIsExporting(false);
    }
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

  const toggleSort = (field: FinanceOpsSortField) => {
    const nextDir =
      filters.sortField === field && filters.sortDir === "desc"
        ? "asc"
        : "desc";
    updateParams({ sort: `${field}.${nextDir}` });
  };

  const handleDelete = async (entry: FinanceOperationEntry) => {
    setDeletingId(entry.id);
    try {
      const res = await deleteFinanceOperationAction(entry.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${entry.category} entry deleted`);
    } finally {
      setDeletingId(null);
    }
  };

  const openRecordIncome = () => {
    setEditingEntry(null);
    setDialogFlow("income");
    setDialogOpen(true);
  };

  const openTrackExpense = () => {
    setEditingEntry(null);
    setDialogFlow("expense");
    setDialogOpen(true);
  };

  const openEditEntry = (entry: FinanceOperationEntry) => {
    setEditingEntry(entry);
    setDialogFlow(entry.flow);
    setDialogOpen(true);
  };

  const periodLabel =
    filters.year === "all" && filters.month === "all"
      ? "All recorded dates"
      : `${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}`;

  return (
    <div className="space-y-6">
      {canViewDashboard ? (
        <div>
          <Link
            href="/finance"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Finance Dashboard
          </Link>
        </div>
      ) : null}

      <PageHeader
        title="Finance Operations"
        description={`Record non-subscription income and track operational expenses (${periodLabel}).`}
        actions={
          <>
            <Link
              href="/finance/operations/payroll"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Calculator
                className="h-4 w-4 text-brand"
                aria-hidden="true"
              />
              Teacher Payroll
            </Link>
            {canExport ? (
              <Button
                variant="secondary"
                onClick={handleExportExcel}
                disabled={isExporting}
              >
                <Download
                  className="h-4 w-4 text-slate-500"
                  aria-hidden="true"
                />
                {isExporting ? "Exporting..." : "Export Excel"}
              </Button>
            ) : null}
            {canWrite ? (
              <>
                <Button variant="secondary" onClick={openTrackExpense}>
                  <Minus
                    className="h-4 w-4 text-rose-600"
                    aria-hidden="true"
                  />
                  Track Expense
                </Button>
                <Button variant="primary" onClick={openRecordIncome}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Record Income
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {/* Operational totals only — no Net Cashflow or subscription totals exposed here */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-emerald-800">
              Other Income (Period)
            </p>
            <ArrowDownLeft
              className="h-4 w-4 text-emerald-600"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {formatFcfa(result.incomeTotalFcfa)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Translation, interpretation, books, and custom inflows
          </p>
        </div>

        <div className="rounded-xl border border-rose-200/80 bg-rose-50/35 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-rose-800">
              Tracked Expenses (Period)
            </p>
            <ArrowUpRight
              className="h-4 w-4 text-rose-600"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {formatFcfa(result.expenseTotalFcfa)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Rent, internet, utilities, office supplies, and operating costs
          </p>
        </div>
      </div>

      {/* Filters */}
      <section
        aria-label="Finance Operations filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Filter by entry flow"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { key: "all", label: "All entries" },
                { key: "income", label: "Income" },
                { key: "expense", label: "Expenses" },
              ] as const
            ).map((tab) => {
              const isSelected =
                tab.key === "all" ? !filters.flow : filters.flow === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() =>
                    updateParams({
                      flow: tab.key === "all" ? undefined : tab.key,
                    })
                  }
                  className={cn(
                    "inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors",
                    isSelected
                      ? "border-brand bg-brand text-white shadow-xs"
                      : "border-slate-200/80 bg-slate-50/90 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-semibold text-slate-800">
              {result.items.length}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-800">{result.total}</span>{" "}
            entries
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label
              htmlFor="finop-search"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <Input
                id="finop-search"
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Category, client/vendor, note..."
                leadingIcon={<Search className="h-4 w-4" />}
                className={searchValue ? "pr-8" : undefined}
              />
              {searchValue ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchValue("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="finop-year"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Year
            </label>
            <Select
              value={filters.year ?? "custom"}
              onValueChange={(val) => {
                if (val !== "custom") handleSelectYear(val);
              }}
            >
              <SelectTrigger id="finop-year">
                <SelectValue placeholder="Custom range" />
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
              htmlFor="finop-month"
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
              <SelectTrigger id="finop-month">
                <SelectValue placeholder="Custom range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All months</SelectItem>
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
              htmlFor="finop-from"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              From date
            </label>
            <AppDateInput
              id="finop-from"
              value={
                filters.year === "all" && filters.month === "all"
                  ? ""
                  : filters.from
              }
              onChange={(iso) => handleDateChange("from", iso)}
            />
          </div>

          <div>
            <label
              htmlFor="finop-to"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              To date
            </label>
            <AppDateInput
              id="finop-to"
              value={
                filters.year === "all" && filters.month === "all"
                  ? ""
                  : filters.to
              }
              onChange={(iso) => handleDateChange("to", iso)}
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="finop-cat-filter"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Category
            </label>
            <Select
              value={filters.category ?? "all"}
              onValueChange={(val) =>
                updateParams({ category: val === "all" ? undefined : val })
              }
            >
              <SelectTrigger id="finop-cat-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {result.categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Table / Empty / Mobile */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {result.items.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
            title="No finance operation entries in this period"
            description="Record an additional income source or track an operational expense, or reset your period filters."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {canWrite ? (
                  <>
                    <Button variant="secondary" onClick={openTrackExpense}>
                      Track Expense
                    </Button>
                    <Button variant="primary" onClick={openRecordIncome}>
                      Record Income
                    </Button>
                  </>
                ) : null}
                <Button
                  variant="secondary"
                  onClick={() => router.push("/finance/operations")}
                >
                  Reset filters
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {SORTABLE_COLUMNS.map((col) => {
                      const isSorted = filters.sortField === col.key;
                      return (
                        <TableHead
                          key={col.key}
                          className={col.alignRight ? "text-right" : undefined}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded py-1 text-left transition-colors hover:text-slate-800",
                              col.alignRight && "ml-auto"
                            )}
                          >
                            <span
                              className={
                                isSorted
                                  ? "font-semibold text-slate-800"
                                  : undefined
                              }
                            >
                              {col.label}
                            </span>
                            {isSorted ? (
                              filters.sortDir === "asc" ? (
                                <ArrowUp
                                  className="h-3.5 w-3.5 text-slate-700"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowDown
                                  className="h-3.5 w-3.5 text-slate-700"
                                  aria-hidden="true"
                                />
                              )
                            ) : (
                              <ChevronsUpDown
                                className="h-3.5 w-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </TableHead>
                      );
                    })}
                    <TableHead>Method</TableHead>
                    <TableHead>Note</TableHead>
                    {canWrite ? (
                      <TableHead className="w-[88px] text-right">
                        Actions
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((entry) => {
                    const isIncome = entry.flow === "income";
                    return (
                      <TableRow key={entry.id}>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                          {formatAppDate(entry.entryDate)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={isIncome ? "success" : "danger"}>
                            {isIncome ? "Income" : "Expense"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {entry.category}
                        </TableCell>
                        <TableCell className="text-slate-700">
                          {entry.counterparty || "—"}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-sm font-semibold",
                            isIncome ? "text-emerald-700" : "text-rose-700"
                          )}
                        >
                          <div>
                            {isIncome ? "+" : "-"}
                            {formatFcfa(entry.amountFcfa)}
                          </div>
                          {entry.basePayoutFcfa != null &&
                          (entry.transactionFeesFcfa ?? 0) > 0 ? (
                            <div className="text-[10px] font-normal text-amber-700">
                              incl. {formatFcfa(entry.transactionFeesFcfa ?? 0)}{" "}
                              fees
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {entry.paymentMethod || "—"}
                        </TableCell>
                        <TableCell className="max-w-[220px] truncate text-xs text-slate-500">
                          {entry.note || "—"}
                        </TableCell>
                        {canWrite ? (
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit ${entry.category}`}
                                onClick={() => openEditEntry(entry)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                              >
                                <Pencil
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${entry.category}`}
                                disabled={deletingId === entry.id}
                                onClick={() => void handleDelete(entry)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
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

            {/* Mobile stacked cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {result.items.map((entry) => {
                const isIncome = entry.flow === "income";
                return (
                  <article key={entry.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant={isIncome ? "success" : "danger"}>
                            {isIncome ? "Income" : "Expense"}
                          </Badge>
                          <span className="text-sm font-semibold text-slate-900">
                            {entry.category}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs text-slate-500">
                          {formatAppDate(entry.entryDate)}
                          {entry.paymentMethod
                            ? ` · ${entry.paymentMethod}`
                            : ""}
                        </p>
                      </div>
                      <p
                        className={cn(
                          "font-mono text-sm font-bold",
                          isIncome ? "text-emerald-700" : "text-rose-700"
                        )}
                      >
                        {isIncome ? "+" : "-"}
                        {formatFcfa(entry.amountFcfa)}
                      </p>
                    </div>
                    {entry.counterparty || entry.note ? (
                      <p className="text-xs text-slate-600">
                        {entry.counterparty}
                        {entry.counterparty && entry.note ? " — " : ""}
                        {entry.note}
                      </p>
                    ) : null}
                    {canWrite ? (
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditEntry(entry)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={deletingId === entry.id}
                          onClick={() => void handleDelete(entry)}
                        >
                          Delete
                        </Button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </>
        )}

        <Pagination
          page={result.page}
          size={result.size as PageSize}
          total={result.total}
          totalPages={result.totalPages}
          onPageChange={(nextPage) =>
            updateParams({ page: String(nextPage) }, { resetPage: false })
          }
          onSizeChange={(nextSize) => updateParams({ size: String(nextSize) })}
        />
      </div>

      <FinanceOperationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialFlow={dialogFlow}
        entry={editingEntry}
      />
    </div>
  );
}
