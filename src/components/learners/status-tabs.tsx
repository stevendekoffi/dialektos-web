"use client";

import * as React from "react";
import { AlertCircle, Clock } from "lucide-react";
import type { LearnerStatus } from "@/lib/domain/status";
import type { RenewalFilter } from "@/lib/validation/filters";
import { cn } from "@/lib/utils";

export interface StatusTabsProps {
  activeStatus?: LearnerStatus;
  activeRenewal?: RenewalFilter;
  shownCount: number;
  filteredTotal: number;
  onSelectStatus: (status: "all" | LearnerStatus) => void;
  onToggleUrgentRenewal: () => void;
  onToggleExpiredRenewal: () => void;
}

interface TabItem {
  key: "all" | LearnerStatus;
  label: string;
  dotColor?: string;
}

export function StatusTabs({
  activeStatus,
  activeRenewal,
  shownCount,
  filteredTotal,
  onSelectStatus,
  onToggleUrgentRenewal,
  onToggleExpiredRenewal,
}: StatusTabsProps) {
  const tabs: TabItem[] = [
    { key: "all", label: "All learners" },
    {
      key: "active",
      label: "Active",
      dotColor: "bg-emerald-500",
    },
    {
      key: "paused",
      label: "Paused",
      dotColor: "bg-amber-500",
    },
    {
      key: "churn",
      label: "Churn",
      dotColor: "bg-rose-500",
    },
  ];

  const isUrgentActive = activeRenewal === "urgent";
  const isExpiredActive = activeRenewal === "expired";
  const hasRenewalShortcut = isUrgentActive || isExpiredActive;

  return (
    <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
        <div
          role="tablist"
          aria-label="Filter learners by status"
          className="contents md:flex md:flex-wrap md:items-center md:gap-1.5"
        >
          {tabs.map((tab) => {
            const isSelected =
              !hasRenewalShortcut &&
              (tab.key === "all" ? !activeStatus : activeStatus === tab.key);
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectStatus(tab.key)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors md:gap-2 md:px-3",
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

        <button
          type="button"
          aria-pressed={isUrgentActive}
          onClick={onToggleUrgentRenewal}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors md:px-3",
            isUrgentActive
              ? "border-rose-600 bg-rose-600 text-white shadow-xs"
              : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
          )}
        >
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Expiring ≤ 7d</span>
        </button>

        <button
          type="button"
          aria-pressed={isExpiredActive}
          onClick={onToggleExpiredRenewal}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors md:px-3",
            isExpiredActive
              ? "border-rose-700 bg-rose-700 text-white shadow-xs"
              : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
          )}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Expired</span>
        </button>
      </div>

      <p className="text-xs text-slate-500">
        Showing {shownCount} of {filteredTotal} learners
      </p>
    </div>
  );
}
