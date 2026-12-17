"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  UserPlus,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LevelBadge } from "@/components/learners/level-badge";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { RowActions } from "@/components/learners/row-actions";
import { StatusBadge } from "@/components/learners/status-badge";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type { LearnerOverview, PaginatedResult } from "@/lib/data/types";
import {
  formatAppDate,
  formatPauseCountdownLabel,
} from "@/lib/domain/renewal";
import {
  formatSortParam,
  type LearnerFilters,
  type LearnerSortField,
  type PageSize,
} from "@/lib/validation/filters";

export interface LearnersTableProps {
  result: PaginatedResult<LearnerOverview>;
  filters: LearnerFilters;
  onEditLearner: (learner: LearnerOverview) => void;
  onRenewLearner: (learner: LearnerOverview) => void;
  onRecordCompletion: (learner: LearnerOverview) => void;
  onPauseLearner: (learner: LearnerOverview) => void;
  onResumeLearner: (learner: LearnerOverview) => void;
  onChurnLearner: (learner: LearnerOverview) => void;
  onSendCustomEmail: (learner: LearnerOverview) => void;
  onAddLearner: () => void;
  onResetFilters: () => void;
}

function NextPaymentCell({ learner }: { learner: LearnerOverview }) {
  if (learner.status === "churn") {
    return (
      <div className="space-y-0.5">
        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
          Churned
        </span>
        {learner.churnedAt ? (
          <p className="font-mono text-[11px] text-slate-400">
            {formatAppDate(learner.churnedAt)}
          </p>
        ) : null}
      </div>
    );
  }

  if (learner.status === "paused") {
    const pauseLeft = learner.pauseDaysLeft;
    const isDue = pauseLeft !== null && pauseLeft !== undefined && pauseLeft <= 0;
    const label =
      pauseLeft !== null && pauseLeft !== undefined
        ? formatPauseCountdownLabel(pauseLeft)
        : "Paused";

    return (
      <div className="space-y-0.5">
        <span
          className={
            isDue
              ? "inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-medium text-rose-700"
              : "inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-700"
          }
        >
          {label}
        </span>
        <p className="font-mono text-[11px] text-slate-400">
          {learner.pauseUntil ? `Return: ${formatAppDate(learner.pauseUntil)}` : "Paused"}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <RenewalBadge daysLeft={learner.daysLeft} />
      <p className="font-mono text-[11px] text-slate-400">
        {formatAppDate(learner.nextPaymentDate)}
        {learner.nextPaymentType === "completion" ? " · 2nd installment" : ""}
      </p>
    </div>
  );
}

interface ColumnDef {
  field: LearnerSortField;
  label: string;
}

const SORTABLE_COLUMNS: ColumnDef[] = [
  { field: "name", label: "Name" },
  { field: "email", label: "Email" },
  { field: "english_level", label: "English level" },
  { field: "plan", label: "Subscription plan" },
  { field: "days_left", label: "Next Payment" },
  { field: "enrolled_at", label: "Enrolled" },
  { field: "status", label: "Status" },
];

export function LearnersTable({
  result,
  filters,
  onEditLearner,
  onRenewLearner,
  onRecordCompletion,
  onPauseLearner,
  onResumeLearner,
  onChurnLearner,
  onSendCustomEmail,
  onAddLearner,
  onResetFilters,
}: LearnersTableProps) {
  const { updateParams } = useUpdateSearchParams();

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.level ||
      filters.plan ||
      filters.country ||
      filters.renewal ||
      filters.status !== "active"
  );

  const handleSort = (field: LearnerSortField) => {
    const nextDir =
      filters.sortField === field
        ? filters.sortDir === "asc"
          ? "desc"
          : "asc"
        : field === "enrolled_at"
          ? "desc"
          : "asc";
    updateParams({ sort: formatSortParam(field, nextDir) });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {result.items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title={
            hasActiveFilters
              ? "No learners match your filters"
              : "No learners enrolled yet"
          }
          description={
            hasActiveFilters
              ? "Try adjusting your search query, CEFR level, plan, country, or status."
              : "Add your first corporate English learner to start tracking progress and renewals."
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" onClick={onResetFilters}>
                Clear all filters
              </Button>
            ) : (
              <Button variant="primary" onClick={onAddLearner}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add learner
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop table view */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="learners-table-caption"
            className="hidden overflow-x-auto md:block"
          >
            <Table className="min-w-[960px]">
              <caption id="learners-table-caption" className="sr-only">
                Directory of enrolled English learners
              </caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {SORTABLE_COLUMNS.map((col) => {
                    const isSorted = filters.sortField === col.field;
                    const ariaSort = isSorted
                      ? filters.sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined;

                    return (
                      <TableHead
                        key={col.field}
                        aria-sort={ariaSort}
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.field)}
                          className="flex h-11 w-full items-center gap-1.5 px-4 text-left text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
                        >
                          <span
                            className={
                              isSorted ? "font-semibold text-slate-800" : undefined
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
                  <TableHead className="w-[72px] text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((learner) => (
                  <TableRow key={learner.id}>
                    <TableCell className="py-3.5">
                      <Link
                        href={`/learners/${learner.id}`}
                        className="group inline-flex items-center gap-3 rounded-md focus-visible:outline-brand"
                      >
                        <Avatar name={learner.fullName} size="md" />
                        <span className="font-medium text-slate-900 group-hover:text-brand group-hover:underline">
                          {learner.fullName}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {learner.email}
                    </TableCell>
                    <TableCell>
                      <LevelBadge level={learner.englishLevel} />
                    </TableCell>
                    <TableCell className="font-medium text-slate-700">
                      {learner.planName}
                    </TableCell>
                    <TableCell>
                      <NextPaymentCell learner={learner} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                      {formatAppDate(learner.enrolledAt)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={learner.status} />
                    </TableCell>
                    <TableCell className="text-center">
                      <RowActions
                        learner={learner}
                        onEdit={onEditLearner}
                        onRenew={onRenewLearner}
                        onRecordCompletion={onRecordCompletion}
                        onPause={onPauseLearner}
                        onResume={onResumeLearner}
                        onChurn={onChurnLearner}
                        onSendCustomEmail={onSendCustomEmail}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile stacked cards view */}
          <div className="divide-y divide-slate-100 md:hidden">
            {result.items.map((learner) => (
              <article key={learner.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/learners/${learner.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <Avatar name={learner.fullName} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {learner.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {learner.email}
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusBadge status={learner.status} />
                    <RowActions
                      learner={learner}
                      onEdit={onEditLearner}
                      onRenew={onRenewLearner}
                      onRecordCompletion={onRecordCompletion}
                      onPause={onPauseLearner}
                      onResume={onResumeLearner}
                      onChurn={onChurnLearner}
                      onSendCustomEmail={onSendCustomEmail}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-100 bg-slate-50/75 p-2.5 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-400">Plan</p>
                    <p className="mt-0.5 font-semibold text-slate-800">
                      {learner.planName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">English level</p>
                    <div className="mt-0.5">
                      <LevelBadge level={learner.englishLevel} />
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {learner.status === "churn"
                        ? "Churn date"
                        : learner.status === "paused"
                          ? "Pause return"
                          : "Next Payment"}
                    </p>
                    <div className="mt-0.5">
                      <NextPaymentCell learner={learner} />
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Enrolled</p>
                    <p className="mt-0.5 font-mono text-xs font-medium text-slate-700">
                      {formatAppDate(learner.enrolledAt)}
                    </p>
                  </div>
                </div>

                {learner.pendingCompletionFcfa > 0 ? (
                  <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900">
                    <span>2nd installment balance</span>
                    <span className="font-mono font-semibold">
                      {new Intl.NumberFormat("fr-FR").format(
                        learner.pendingCompletionFcfa
                      )}{" "}
                      FCFA
                    </span>
                  </div>
                ) : null}
              </article>
            ))}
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
  );
}
