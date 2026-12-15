"use client";

import * as React from "react";
import { format, parseISO } from "date-fns";
import { RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type { OperationsOptions } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import {
  ACTION_TASK_FILTER_LABELS,
  ACTION_TASK_TYPES,
  CALL_SUBTYPES,
  CALL_SUBTYPE_LABELS,
  type ActionTaskType,
} from "@/lib/domain/operations";
import { cn } from "@/lib/utils";
import type { OperationFilters } from "@/lib/validation/operations";

function formatMonthLabel(ym: string): string {
  try {
    return format(parseISO(`${ym}-01`), "MMMM yyyy");
  } catch {
    return ym;
  }
}

export interface OperationsFiltersProps {
  filters: OperationFilters;
  years: string[];
  months: string[];
  options: OperationsOptions;
  shownCount: number;
  filteredTotal: number;
  onResetFilters: () => void;
}

export function OperationsFilters({
  filters,
  years,
  months,
  options,
  shownCount,
  filteredTotal,
  onResetFilters,
}: OperationsFiltersProps) {
  const { updateParams } = useUpdateSearchParams();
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

  const monthsForYear = React.useMemo(() => {
    if (!filters.year || filters.year === "all") return months;
    return months.filter((m) => m.startsWith(`${filters.year}-`));
  }, [months, filters.year]);

  const handleYearChange = (nextYear: string) => {
    updateParams({
      year: nextYear,
      month: "all",
      from: undefined,
      to: undefined,
    });
  };

  const handleMonthChange = (nextMonth: string) => {
    if (nextMonth === "all") {
      updateParams({
        month: "all",
        year: filters.year ?? undefined,
        from: undefined,
        to: undefined,
      });
    } else {
      updateParams({
        year: nextMonth.slice(0, 4),
        month: nextMonth,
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
        year: "all",
      });
    } else {
      updateParams({
        from: filters.from,
        to: value,
        month: undefined,
        year: "all",
      });
    }
  };

  const hasExtraFilters = Boolean(
    filters.q ||
      filters.teacherId ||
      filters.learnerId ||
      filters.taskType ||
      filters.callSubtype ||
      filters.level
  );

  return (
    <section
      aria-label="Filter action reports"
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
    >
      {/* Task quick pills + counter */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              updateParams({ task: undefined, subtype: undefined })
            }
            className={cn(
              "inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors",
              !filters.taskType
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-slate-200/80 bg-slate-50/90 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            All actions
          </button>
          {ACTION_TASK_TYPES.map((task: ActionTaskType) => {
            const isSelected = filters.taskType === task;
            return (
              <button
                key={task}
                type="button"
                onClick={() =>
                  updateParams({
                    task,
                    subtype: task === "call" ? filters.callSubtype : undefined,
                  })
                }
                className={cn(
                  "inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors",
                  isSelected
                    ? "border-brand bg-brand text-white shadow-xs"
                    : "border-slate-200/80 bg-slate-50/90 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                {ACTION_TASK_FILTER_LABELS[task]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {hasExtraFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-7 px-2 text-xs text-slate-500"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-semibold text-slate-800">{shownCount}</span>{" "}
            of{" "}
            <span className="font-semibold text-slate-800">
              {filteredTotal}
            </span>{" "}
            actions
          </p>
        </div>
      </div>

      {/* Time & Entity Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <div className="sm:col-span-2 lg:col-span-2">
          <label
            htmlFor="ops-search"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Search
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              id="ops-search"
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Participant, teacher, or topic..."
              className="pl-9 pr-8"
            />
            {searchValue ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchValue("");
                  updateParams({ q: undefined }, { replace: true });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor="ops-year"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Year
          </label>
          <Select
            value={filters.year ?? "all"}
            onValueChange={handleYearChange}
          >
            <SelectTrigger id="ops-year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All years</SelectItem>
              {years.map((yr) => (
                <SelectItem key={yr} value={yr}>
                  {yr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label
            htmlFor="ops-month"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Month
          </label>
          <Select
            value={filters.month ?? "custom"}
            onValueChange={(val) => {
              if (val !== "custom") handleMonthChange(val);
            }}
          >
            <SelectTrigger id="ops-month">
              <SelectValue placeholder="Custom range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {filters.year && filters.year !== "all"
                  ? `Full Year (${filters.year})`
                  : "All months"}
              </SelectItem>
              {monthsForYear.map((ym) => (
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

        <div className="hidden md:block">
          <label
            htmlFor="ops-from"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            From date
          </label>
          <AppDateInput
            id="ops-from"
            value={filters.from}
            onChange={(iso) => handleDateChange("from", iso)}
          />
        </div>

        <div className="hidden md:block">
          <label
            htmlFor="ops-to"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            To date
          </label>
          <AppDateInput
            id="ops-to"
            value={filters.to}
            onChange={(iso) => handleDateChange("to", iso)}
          />
        </div>

        <div>
          <label
            htmlFor="ops-teacher"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Teacher
          </label>
          <Select
            value={filters.teacherId ?? "all"}
            onValueChange={(val) =>
              updateParams({ teacher: val === "all" ? undefined : val })
            }
          >
            <SelectTrigger id="ops-teacher">
              <SelectValue placeholder="All teachers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All teachers</SelectItem>
              {options.teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label
            htmlFor="ops-learner"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Participant
          </label>
          <Select
            value={filters.learnerId ?? "all"}
            onValueChange={(val) =>
              updateParams({ learner: val === "all" ? undefined : val })
            }
          >
            <SelectTrigger id="ops-learner">
              <SelectValue placeholder="All participants" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All participants</SelectItem>
              {options.learners.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Secondary refinement row */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <div className="w-44">
          <label htmlFor="ops-level" className="sr-only">
            CEFR Level
          </label>
          <Select
            value={filters.level ?? "all"}
            onValueChange={(val) =>
              updateParams({ level: val === "all" ? undefined : val })
            }
          >
            <SelectTrigger id="ops-level" className="h-8 text-xs">
              <SelectValue placeholder="All levels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All CEFR levels</SelectItem>
              {CEFR_LEVELS.map((lvl) => (
                <SelectItem key={lvl} value={lvl}>
                  {formatCefrLabel(lvl)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {!filters.taskType || filters.taskType === "call" ? (
          <div className="w-44">
            <label htmlFor="ops-call-subtype" className="sr-only">
              Call subtype
            </label>
            <Select
              value={filters.callSubtype ?? "all"}
              onValueChange={(val) =>
                updateParams({ subtype: val === "all" ? undefined : val })
              }
            >
              <SelectTrigger id="ops-call-subtype" className="h-8 text-xs">
                <SelectValue placeholder="All call types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All call types</SelectItem>
                {CALL_SUBTYPES.map((sub) => (
                  <SelectItem key={sub} value={sub}>
                    {CALL_SUBTYPE_LABELS[sub]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
    </section>
  );
}
