"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  ClipboardList,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { deleteActionReportAction } from "@/app/(staff)/operations/actions";
import { LevelBadge } from "@/components/learners/level-badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type { ActionReport, PaginatedResult } from "@/lib/data/types";
import {
  ACTION_TASK_SHORT_LABELS,
  CALL_SUBTYPE_LABELS,
  formatScoreValue,
  type ActionTaskType,
} from "@/lib/domain/operations";
import { formatAppDate } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";
import type { PageSize } from "@/lib/validation/filters";
import {
  formatOperationSortParam,
  type OperationFilters,
  type OperationSortField,
} from "@/lib/validation/operations";

export interface OperationsTableProps {
  result: PaginatedResult<ActionReport>;
  filters: OperationFilters;
  canWrite: boolean;
  onEditReport: (report: ActionReport) => void;
  onAddReport: () => void;
  onResetFilters: () => void;
}

const SORTABLE_COLUMNS: Array<{ field: OperationSortField; label: string }> = [
  { field: "action_date", label: "Date" },
  { field: "task_type", label: "Task" },
  { field: "teacher", label: "Teacher" },
  { field: "participant", label: "Participant" },
  { field: "cefr_level", label: "Level" },
];

const TASK_BADGE_STYLES: Record<ActionTaskType, string> = {
  call: "border-indigo-200 bg-indigo-50 text-indigo-700",
  live_session: "border-sky-200 bg-sky-50 text-sky-700",
  workout: "border-emerald-200 bg-emerald-50 text-emerald-700",
  weekend_activity: "border-amber-200 bg-amber-50 text-amber-800",
  unit_test: "border-purple-200 bg-purple-50 text-purple-700",
};

function ScorePill({
  totalScore,
  maxScore,
}: {
  totalScore: number | null;
  maxScore: number | null;
}) {
  if (totalScore === null || maxScore === null) {
    return <span className="font-mono text-xs text-slate-400">—</span>;
  }
  const pct = (totalScore / maxScore) * 100;
  const colorClass =
    pct >= 70
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : pct >= 50
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold",
        colorClass
      )}
    >
      {formatScoreValue(totalScore)} / {maxScore}
    </span>
  );
}

export function OperationsTable({
  result,
  filters,
  canWrite,
  onEditReport,
  onAddReport,
  onResetFilters,
}: OperationsTableProps) {
  const { updateParams } = useUpdateSearchParams();
  const [deletingReport, setDeletingReport] =
    React.useState<ActionReport | null>(null);
  const [isDeleting, startDelete] = React.useTransition();

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.teacherId ||
      filters.learnerId ||
      filters.taskType ||
      filters.callSubtype ||
      filters.level
  );

  const handleSort = (field: OperationSortField) => {
    const nextDir =
      filters.sortField === field && filters.sortDir === "asc"
        ? "desc"
        : "asc";
    updateParams({ sort: formatOperationSortParam(field, nextDir) });
  };

  const handleConfirmDelete = () => {
    if (!deletingReport) return;
    startDelete(async () => {
      const res = await deleteActionReportAction(deletingReport.id);
      if (res.ok) {
        toast.success("Action report removed");
        setDeletingReport(null);
      } else {
        toast.error(res.error);
      }
    });
  };

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {result.items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
            title={
              hasActiveFilters
                ? "No actions match your filters"
                : "No actions logged in this period"
            }
            description={
              hasActiveFilters
                ? "Try adjusting the year, month, teacher, participant, or task filter."
                : "Log your first call, live session, workout, week-end activity, or unit test."
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" onClick={onResetFilters}>
                  Clear filters
                </Button>
              ) : canWrite ? (
                <Button variant="primary" onClick={onAddReport}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add action
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[1040px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {SORTABLE_COLUMNS.map((col) => {
                      const isSorted = filters.sortField === col.field;
                      return (
                        <TableHead key={col.field} className="p-0">
                          <button
                            type="button"
                            onClick={() => handleSort(col.field)}
                            className="flex h-11 w-full items-center gap-1.5 px-4 text-left text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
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
                                <ArrowUp className="h-3.5 w-3.5 text-slate-700" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-slate-700" />
                              )
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400" />
                            )}
                          </button>
                        </TableHead>
                      );
                    })}
                    <TableHead className="px-4 text-xs font-medium text-slate-500">
                      Topic / Comment
                    </TableHead>
                    <TableHead className="px-4 text-xs font-medium text-slate-500">
                      Criteria
                    </TableHead>
                    <TableHead className="p-0">
                      <button
                        type="button"
                        onClick={() => handleSort("score")}
                        className="flex h-11 w-full items-center gap-1.5 px-4 text-left text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
                      >
                        <span
                          className={
                            filters.sortField === "score"
                              ? "font-semibold text-slate-800"
                              : undefined
                          }
                        >
                          Score
                        </span>
                        {filters.sortField === "score" ? (
                          filters.sortDir === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5 text-slate-700" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-slate-700" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </TableHead>
                    {canWrite ? (
                      <TableHead className="w-[64px] text-center">
                        Actions
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                        {formatAppDate(item.actionDate)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                              TASK_BADGE_STYLES[item.taskType]
                            )}
                          >
                            {ACTION_TASK_SHORT_LABELS[item.taskType]}
                          </span>
                          {item.taskType === "call" && item.callSubtype ? (
                            <span className="text-[11px] text-slate-500">
                              {CALL_SUBTYPE_LABELS[item.callSubtype]}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium text-slate-700">
                        {item.teacherId ? (
                          <Link
                            href={`/teachers/${item.teacherId}`}
                            className="hover:text-brand hover:underline"
                          >
                            {item.teacherName}
                          </Link>
                        ) : (
                          item.teacherName
                        )}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {item.learnerId ? (
                          <Link
                            href={`/learners/${item.learnerId}`}
                            className="hover:text-brand hover:underline"
                          >
                            {item.participantLabel}
                          </Link>
                        ) : (
                          <span>{item.participantLabel}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {item.cefrLevel ? (
                          <LevelBadge level={item.cefrLevel} />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[240px]">
                        <p className="truncate text-xs text-slate-600" title={item.topicComment}>
                          {item.topicComment || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        {item.taskType === "call" &&
                        item.callSubtype === "dictation" &&
                        (item.dictationScore !== null ||
                          item.readingPronunciationScore !== null) ? (
                          <div className="flex flex-wrap gap-1 font-mono text-[11px] text-slate-600">
                            <Badge variant="neutral">
                              Dict:{formatScoreValue(item.dictationScore)}
                            </Badge>
                            <Badge variant="neutral">
                              R&amp;P:
                              {formatScoreValue(item.readingPronunciationScore)}
                            </Badge>
                          </div>
                        ) : item.taskType === "call" &&
                          (item.grammarScore !== null ||
                            item.lexicalScore !== null ||
                            item.pronunciationScore !== null ||
                            item.fluencyScore !== null) ? (
                          <div className="flex flex-wrap gap-1 font-mono text-[11px] text-slate-600">
                            <Badge variant="neutral">
                              G:{formatScoreValue(item.grammarScore)}
                            </Badge>
                            <Badge variant="neutral">
                              L:{formatScoreValue(item.lexicalScore)}
                            </Badge>
                            <Badge variant="neutral">
                              P:{formatScoreValue(item.pronunciationScore)}
                            </Badge>
                            <Badge variant="neutral">
                              F:{formatScoreValue(item.fluencyScore)}
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <ScorePill
                          totalScore={item.totalScore}
                          maxScore={item.maxScore}
                        />
                      </TableCell>
                      {canWrite ? (
                        <TableCell className="text-center">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Actions for ${item.participantLabel}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => onEditReport(item)}>
                                <Pencil className="h-4 w-4 text-slate-400" />
                                Edit action
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                destructive
                                onSelect={() => setDeletingReport(item)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete action
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile stacked cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {result.items.map((item) => (
                <article key={item.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                            TASK_BADGE_STYLES[item.taskType]
                          )}
                        >
                          {ACTION_TASK_SHORT_LABELS[item.taskType]}
                          {item.taskType === "call" && item.callSubtype
                            ? ` · ${CALL_SUBTYPE_LABELS[item.callSubtype]}`
                            : ""}
                        </span>
                        {item.cefrLevel ? (
                          <LevelBadge level={item.cefrLevel} />
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        {item.participantLabel}
                      </p>
                      <p className="text-xs text-slate-500">
                        Teacher: {item.teacherName} ·{" "}
                        <span className="font-mono">
                          {formatAppDate(item.actionDate)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ScorePill
                        totalScore={item.totalScore}
                        maxScore={item.maxScore}
                      />
                      {canWrite ? (
                        <button
                          type="button"
                          aria-label={`Edit ${item.participantLabel}`}
                          onClick={() => onEditReport(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {item.topicComment ? (
                    <p className="text-xs text-slate-600">{item.topicComment}</p>
                  ) : null}
                  {item.taskType === "call" &&
                  item.callSubtype === "dictation" &&
                  (item.dictationScore !== null ||
                    item.readingPronunciationScore !== null) ? (
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-slate-600">
                      <Badge variant="neutral">
                        Dict: {formatScoreValue(item.dictationScore)}
                      </Badge>
                      <Badge variant="neutral">
                        Read &amp; Pron:{" "}
                        {formatScoreValue(item.readingPronunciationScore)}
                      </Badge>
                    </div>
                  ) : item.taskType === "call" &&
                    (item.grammarScore !== null ||
                      item.lexicalScore !== null ||
                      item.pronunciationScore !== null ||
                      item.fluencyScore !== null) ? (
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-slate-600">
                      <Badge variant="neutral">
                        Gram: {formatScoreValue(item.grammarScore)}
                      </Badge>
                      <Badge variant="neutral">
                        Lex: {formatScoreValue(item.lexicalScore)}
                      </Badge>
                      <Badge variant="neutral">
                        Pron: {formatScoreValue(item.pronunciationScore)}
                      </Badge>
                      <Badge variant="neutral">
                        Fluency: {formatScoreValue(item.fluencyScore)}
                      </Badge>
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

      <Dialog
        open={Boolean(deletingReport)}
        onOpenChange={(open) => {
          if (!open) setDeletingReport(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete action report</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove this{" "}
              <span className="font-medium text-slate-700">
                {deletingReport
                  ? ACTION_TASK_SHORT_LABELS[deletingReport.taskType]
                  : "action"}
              </span>{" "}
              record for{" "}
              <span className="font-medium text-slate-700">
                {deletingReport?.participantLabel}
              </span>
              ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setDeletingReport(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete action"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
