"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import { cn } from "@/lib/utils";
import {
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  type TeacherFilters,
  type TeacherStatus,
} from "@/lib/validation/teacher";

export interface TeachersFiltersProps {
  filters: TeacherFilters;
  shownCount: number;
  filteredTotal: number;
}

export function TeachersFilters({
  filters,
  shownCount,
  filteredTotal,
}: TeachersFiltersProps) {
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

  const handleStatusChange = (value: "all" | TeacherStatus) => {
    if (value === "active") {
      updateParams({ status: undefined });
    } else if (value === "all") {
      updateParams({ status: "all" });
    } else {
      updateParams({ status: value });
    }
  };

  const tabs: Array<{
    key: "all" | TeacherStatus;
    label: string;
    dotColor?: string;
  }> = [
    { key: "all", label: "All teachers" },
    { key: "active", label: "Active", dotColor: "bg-emerald-500" },
    { key: "churn", label: "Churn", dotColor: "bg-rose-500" },
  ];

  return (
    <section
      aria-label="Teacher filters"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter teachers by status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {tabs.map((tab) => {
            const isSelected =
              tab.key === "all" ? !filters.status : filters.status === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleStatusChange(tab.key)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors",
                  isSelected
                    ? "border-brand bg-brand text-white shadow-xs"
                    : "border-slate-200/80 bg-slate-50/90 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                {tab.dotColor ? (
                  <span
                    aria-hidden="true"
                    className={cn("h-1.5 w-1.5 rounded-full", tab.dotColor)}
                  />
                ) : null}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500">
          Showing {shownCount} of {filteredTotal} teachers
        </p>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:mt-4 md:grid-cols-3">
        <div>
          <label
            htmlFor="teacher-filter-q"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Name, email, or phone
          </label>
          <div className="relative">
            <Input
              id="teacher-filter-q"
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Filter by name, email, or phone..."
              leadingIcon={<Search className="h-4 w-4" />}
              className={searchValue ? "pr-8" : undefined}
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

        <div className="hidden md:block">
          <label
            htmlFor="teacher-filter-level"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Class taught
          </label>
          <Select
            value={filters.level ?? "all"}
            onValueChange={(value) =>
              updateParams({ level: value === "all" ? undefined : value })
            }
          >
            <SelectTrigger id="teacher-filter-level">
              <SelectValue placeholder="All classes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All classes</SelectItem>
              {CEFR_LEVELS.map((level) => (
                <SelectItem key={level} value={level}>
                  {formatCefrLabel(level)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="hidden md:block">
          <label
            htmlFor="teacher-filter-status"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Status
          </label>
          <Select
            value={filters.status ?? "all"}
            onValueChange={(value) =>
              handleStatusChange(value as "all" | TeacherStatus)
            }
          >
            <SelectTrigger id="teacher-filter-status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {TEACHER_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {TEACHER_STATUS_LABELS[st]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  );
}
