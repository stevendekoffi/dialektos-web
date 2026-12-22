"use client";

import * as React from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarCheck,
  ChevronsUpDown,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteAttendanceAction } from "@/app/(staff)/operations/attendance/actions";
import { LevelBadge } from "@/components/learners/level-badge";
import { AttendanceDetailDialog } from "@/components/operations/attendance-detail-dialog";
import { TrackAttendanceDrawer } from "@/components/operations/track-attendance-drawer";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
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
import type {
  AttendanceListResult,
  LiveSessionAttendance,
  OperationsOptions,
  SchoolClass,
} from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import { formatAppDate } from "@/lib/domain/renewal";
import type {
  AttendanceFilters,
  AttendanceSortField,
} from "@/lib/validation/attendance";
import type { PageSize } from "@/lib/validation/filters";

export interface AttendanceWorkspaceProps {
  result: AttendanceListResult;
  filters: AttendanceFilters;
  years: string[];
  months: string[];
  options: OperationsOptions;
  classes?: SchoolClass[];
  canWrite: boolean;
}

function formatMonthLabel(ym: string): string {
  const parsed = parseISO(`${ym}-01`);
  return format(parsed, "MMMM yyyy");
}

function buildQuery(filters: Partial<AttendanceFilters>): string {
  const params = new URLSearchParams();
  if (filters.year) params.set("year", filters.year);
  if (filters.month) params.set("month", filters.month);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.level) params.set("level", filters.level);
  if (filters.teacherId) params.set("teacher", filters.teacherId);
  if (filters.q) params.set("q", filters.q);
  if (filters.sortField) {
    params.set("sort", `${filters.sortField}.${filters.sortDir ?? "desc"}`);
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.size && filters.size !== 10) params.set("size", String(filters.size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function AttendanceWorkspace({
  result,
  filters,
  years,
  months,
  options,
  classes = [],
  canWrite,
}: AttendanceWorkspaceProps) {
  const router = useRouter();
  const [searchValue, setSearchValue] = React.useState(filters.q);
  const [prevFiltersQ, setPrevFiltersQ] = React.useState(filters.q);
  if (filters.q !== prevFiltersQ) {
    setPrevFiltersQ(filters.q);
    setSearchValue(filters.q);
  }
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingSession, setEditingSession] =
    React.useState<LiveSessionAttendance | null>(null);
  const [viewingSession, setViewingSession] =
    React.useState<LiveSessionAttendance | null>(null);
  const [confirmDelete, setConfirmDelete] =
    React.useState<LiveSessionAttendance | null>(null);
  const [isDeleting, startDeleteTransition] = React.useTransition();

  const navigateWith = React.useCallback(
    (patch: Partial<AttendanceFilters>, resetPage = true) => {
      const next: Partial<AttendanceFilters> = {
        ...filters,
        ...patch,
        page: resetPage ? 1 : (patch.page ?? filters.page),
      };
      router.push(`/operations/attendance${buildQuery(next)}`);
    },
    [filters, router]
  );

  React.useEffect(() => {
    if (searchValue === filters.q) return;
    const t = window.setTimeout(() => {
      navigateWith({ q: searchValue });
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchValue, filters.q, navigateWith]);

  const handleYearChange = (val: string) => {
    if (val === "all") {
      navigateWith({
        year: "all",
        month: "all",
        from: undefined,
        to: undefined,
      });
    } else {
      navigateWith({
        year: val,
        month: "all",
        from: `${val}-01-01`,
        to: `${val}-12-31`,
      });
    }
  };

  const handleMonthChange = (val: string) => {
    if (val === "all") {
      const targetYear =
        filters.year && filters.year !== "all"
          ? filters.year
          : filters.to.slice(0, 4);
      navigateWith({
        year: targetYear,
        month: "all",
        from: `${targetYear}-01-01`,
        to: `${targetYear}-12-31`,
      });
    } else {
      navigateWith({
        year: val.slice(0, 4),
        month: val,
        from: undefined,
        to: undefined,
      });
    }
  };

  const handleDateChange = (bound: "from" | "to", iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const nextFrom = bound === "from" ? iso : filters.from;
    const nextTo = bound === "to" ? iso : filters.to;
    navigateWith({
      year: undefined,
      month: undefined,
      from: nextFrom <= nextTo ? nextFrom : nextTo,
      to: nextFrom <= nextTo ? nextTo : nextFrom,
    });
  };

  const handleSort = (field: AttendanceSortField) => {
    const nextDir =
      filters.sortField === field && filters.sortDir === "desc" ? "asc" : "desc";
    navigateWith({ sortField: field, sortDir: nextDir }, false);
  };

  const handleOpenAdd = () => {
    setEditingSession(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (session: LiveSessionAttendance) => {
    setEditingSession(session);
    setDrawerOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    startDeleteTransition(async () => {
      const res = await deleteAttendanceAction(confirmDelete.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Attendance sheet removed");
      setConfirmDelete(null);
    });
  };

  const hasActiveFilters =
    Boolean(filters.level) || Boolean(filters.teacherId) || Boolean(filters.q);

  const visibleMonths = React.useMemo(() => {
    if (!filters.year || filters.year === "all") return months;
    return months.filter((m) => m.startsWith(`${filters.year}-`));
  }, [months, filters.year]);

  const periodLabel =
    filters.year === "all" && filters.month === "all"
      ? "All recorded dates"
      : `${formatAppDate(filters.from)} to ${formatAppDate(filters.to)}`;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/operations"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Actions Report
        </Link>
      </div>

      <PageHeader
        title="Live Sessions Attendance"
        description={`Track class attendance sheets (Present, Absent, Excused) by CEFR level and group (${periodLabel}).`}
        actions={
          canWrite ? (
            <Button variant="primary" onClick={handleOpenAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Track Attendance
            </Button>
          ) : undefined
        }
      />

      {/* Filters */}
      <section
        aria-label="Attendance filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="att-filter-year"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Year
            </label>
            <Select
              value={filters.year ?? "custom"}
              onValueChange={(val) => {
                if (val !== "custom") handleYearChange(val);
              }}
            >
              <SelectTrigger id="att-filter-year">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All years</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={y}>
                    {y}
                  </SelectItem>
                ))}
                {!filters.year ? (
                  <SelectItem value="custom">Custom</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="att-filter-month"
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
              <SelectTrigger id="att-filter-month">
                <SelectValue placeholder="Custom range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All months</SelectItem>
                {visibleMonths.map((ym) => (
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
              htmlFor="att-filter-from"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              From date
            </label>
            <AppDateInput
              id="att-filter-from"
              value={filters.from}
              onChange={(iso) => handleDateChange("from", iso)}
            />
          </div>

          <div>
            <label
              htmlFor="att-filter-to"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              To date
            </label>
            <AppDateInput
              id="att-filter-to"
              value={filters.to}
              onChange={(iso) => handleDateChange("to", iso)}
            />
          </div>

          <div>
            <label
              htmlFor="att-filter-level"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              CEFR Level
            </label>
            <Select
              value={filters.level ?? "all"}
              onValueChange={(val) =>
                navigateWith({
                  level: val === "all" ? undefined : (val as CefrLevel),
                })
              }
            >
              <SelectTrigger id="att-filter-level">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All levels</SelectItem>
                {CEFR_LEVELS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    {formatCefrLabel(lvl)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label
              htmlFor="att-filter-teacher"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Owner
            </label>
            <Select
              value={filters.teacherId ?? "all"}
              onValueChange={(val) =>
                navigateWith({
                  teacherId: val === "all" ? undefined : val,
                })
              }
            >
              <SelectTrigger id="att-filter-teacher">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All owners</SelectItem>
                {options.teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search attendance sheets"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search class label, topic, owner, or learner name..."
              className="pl-9 pr-9"
            />
            {searchValue ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchValue("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/operations/attendance")}
            >
              Reset filters
            </Button>
          ) : null}
        </div>
      </section>

      {/* Attendance Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {result.items.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
            title="No attendance sheets recorded"
            description={
              hasActiveFilters
                ? "Try clearing your filters or switching to another month or year."
                : "Click Track Attendance to log your first class attendance sheet."
            }
            action={
              hasActiveFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => router.push("/operations/attendance")}
                >
                  Clear filters
                </Button>
              ) : canWrite ? (
                <Button variant="primary" onClick={handleOpenAdd}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Track Attendance
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {(
                      [
                        { field: "session_date", label: "Date" },
                        { field: "class_label", label: "Class / Topic" },
                        { field: "cefr_level", label: "Level" },
                        { field: "teacher", label: "Owner" },
                      ] as const
                    ).map((col) => {
                      const active = filters.sortField === col.field;
                      return (
                        <TableHead key={col.field} className="p-0">
                          <button
                            type="button"
                            onClick={() => handleSort(col.field)}
                            className="flex h-11 w-full items-center gap-1.5 px-4 text-left text-xs font-medium text-slate-500 hover:text-slate-900"
                          >
                            <span
                              className={
                                active ? "font-semibold text-slate-800" : undefined
                              }
                            >
                              {col.label}
                            </span>
                            {active ? (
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
                    <TableHead>Attendance Summary</TableHead>
                    <TableHead className="w-[120px] text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                        {formatAppDate(session.sessionDate)}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setViewingSession(session)}
                          className="text-left group"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-brand group-hover:underline">
                            {session.classLabel || `${session.cefrLevel} Class`}
                          </p>
                          {session.topic ? (
                            <p className="text-xs text-slate-500">
                              {session.topic}
                            </p>
                          ) : null}
                        </button>
                      </TableCell>
                      <TableCell>
                        <LevelBadge level={session.cefrLevel} />
                      </TableCell>
                      <TableCell className="text-sm text-slate-700">
                        {session.teacherName}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="success">
                            {session.presentCount} Present
                          </Badge>
                          <Badge variant="danger">
                            {session.absentCount} Absent
                          </Badge>
                          {session.excusedCount > 0 ? (
                            <Badge variant="warning">
                              {session.excusedCount} Excused
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`View attendance sheet for ${session.classLabel || session.cefrLevel}`}
                            onClick={() => setViewingSession(session)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canWrite ? (
                            <>
                              <button
                                type="button"
                                aria-label={`Edit attendance sheet for ${session.classLabel || session.cefrLevel}`}
                                onClick={() => handleOpenEdit(session)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                              >
                                <Pencil
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete attendance sheet for ${session.classLabel || session.cefrLevel}`}
                                onClick={() => setConfirmDelete(session)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-rose-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {result.items.map((session) => (
                <article key={session.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingSession(session)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {session.classLabel || `${session.cefrLevel} Class`}
                        </span>
                        <LevelBadge level={session.cefrLevel} />
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {formatAppDate(session.sessionDate)} ·{" "}
                        {session.teacherName}
                      </p>
                      {session.topic ? (
                        <p className="mt-1 text-xs text-slate-600">
                          {session.topic}
                        </p>
                      ) : null}
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="View attendance sheet"
                        onClick={() => setViewingSession(session)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {canWrite ? (
                        <>
                          <button
                            type="button"
                            aria-label="Edit attendance sheet"
                            onClick={() => handleOpenEdit(session)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500"
                          >
                            <Pencil
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete attendance sheet"
                            onClick={() => setConfirmDelete(session)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-rose-500"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="success">
                      {session.presentCount} Present
                    </Badge>
                    <Badge variant="danger">
                      {session.absentCount} Absent
                    </Badge>
                    {session.excusedCount > 0 ? (
                      <Badge variant="warning">
                        {session.excusedCount} Excused
                      </Badge>
                    ) : null}
                  </div>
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
            navigateWith({ page: nextPage }, false)
          }
          onSizeChange={(nextSize) => navigateWith({ size: nextSize })}
        />
      </div>

      <TrackAttendanceDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        session={editingSession}
        options={options}
        classes={classes}
      />

      <AttendanceDetailDialog
        open={Boolean(viewingSession)}
        onOpenChange={(next) => {
          if (!next) setViewingSession(null);
        }}
        session={viewingSession}
        canWrite={canWrite}
        onEdit={handleOpenEdit}
      />

      <Dialog
        open={Boolean(confirmDelete)}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete attendance sheet?</DialogTitle>
            <DialogDescription>
              This will permanently remove the{" "}
              <span className="font-medium text-slate-800">
                {confirmDelete?.classLabel || confirmDelete?.cefrLevel}
              </span>{" "}
              attendance sheet from{" "}
              {confirmDelete ? formatAppDate(confirmDelete.sessionDate) : ""} and
              update learner reports accordingly.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
