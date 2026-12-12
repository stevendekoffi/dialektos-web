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
import { CountrySelect } from "@/components/learners/country-select";
import { StatusTabs } from "@/components/learners/status-tabs";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type { Plan } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import {
  LEARNER_STATUSES,
  LEARNER_STATUS_LABELS,
  type LearnerStatus,
} from "@/lib/domain/status";
import type { LearnerFilters } from "@/lib/validation/filters";

export interface LearnersFiltersProps {
  filters: LearnerFilters;
  shownCount: number;
  filteredTotal: number;
  plans: Plan[];
}

export function LearnersFilters({
  filters,
  shownCount,
  filteredTotal,
  plans,
}: LearnersFiltersProps) {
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

  const handleStatusChange = (value: "all" | LearnerStatus) => {
    if (value === "active") {
      updateParams({ status: undefined, renewal: undefined });
    } else if (value === "all") {
      updateParams({ status: "all", renewal: undefined });
    } else {
      updateParams({ status: value, renewal: undefined });
    }
  };

  const handleToggleUrgentRenewal = () => {
    if (filters.renewal === "urgent") {
      updateParams({ renewal: undefined, status: undefined });
    } else {
      updateParams({ renewal: "urgent", status: "all" });
    }
  };

  const handleToggleExpiredRenewal = () => {
    if (filters.renewal === "expired") {
      updateParams({ renewal: undefined, status: undefined });
    } else {
      updateParams({ renewal: "expired", status: "all" });
    }
  };

  return (
    <section
      aria-label="Learner filters"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
    >
      <StatusTabs
        activeStatus={filters.status}
        activeRenewal={filters.renewal}
        shownCount={shownCount}
        filteredTotal={filteredTotal}
        onSelectStatus={handleStatusChange}
        onToggleUrgentRenewal={handleToggleUrgentRenewal}
        onToggleExpiredRenewal={handleToggleExpiredRenewal}
      />

      <div className="mt-3 grid grid-cols-1 gap-3 md:mt-4 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_1fr]">
        <div>
          <label
            htmlFor="filter-q"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Email or name
          </label>
          <div className="relative">
            <Input
              id="filter-q"
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Filter by email or learner name..."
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
            htmlFor="filter-level"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            English level
          </label>
          <Select
            value={filters.level ?? "all"}
            onValueChange={(value) =>
              updateParams({ level: value === "all" ? undefined : value })
            }
          >
            <SelectTrigger id="filter-level">
              <SelectValue placeholder="All levels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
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
            htmlFor="filter-plan"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Subscription plan
          </label>
          <Select
            value={filters.plan ?? "all"}
            onValueChange={(value) =>
              updateParams({ plan: value === "all" ? undefined : value })
            }
          >
            <SelectTrigger id="filter-plan">
              <SelectValue placeholder="All plans" />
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

        <div className="hidden md:block">
          <label
            htmlFor="filter-country"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Country
          </label>
          <CountrySelect
            id="filter-country"
            value={filters.country ?? "all"}
            includeAllOption
            allLabel="All countries"
            onValueChange={(value) =>
              updateParams({ country: value === "all" ? undefined : value })
            }
          />
        </div>

        <div className="hidden md:block">
          <label
            htmlFor="filter-renewal"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Next payment
          </label>
          <Select
            value={filters.renewal ?? "all"}
            onValueChange={(value) =>
              updateParams({ renewal: value === "all" ? undefined : value })
            }
          >
            <SelectTrigger id="filter-renewal">
              <SelectValue placeholder="All payments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All payments</SelectItem>
              <SelectItem value="urgent">Expiring (0–7 days)</SelectItem>
              <SelectItem value="expired">Expired (&lt; 0 days)</SelectItem>
              <SelectItem value="normal">On track (&gt; 7 days)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="hidden md:block">
          <label
            htmlFor="filter-status"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Status
          </label>
          <Select
            value={filters.status ?? "all"}
            onValueChange={(value) =>
              handleStatusChange(value as "all" | LearnerStatus)
            }
          >
            <SelectTrigger id="filter-status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {LEARNER_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {LEARNER_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  );
}
