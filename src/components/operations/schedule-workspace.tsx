"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  Clock,
  GraduationCap,
  List,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import { LevelBadge } from "@/components/learners/level-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { TeacherSearchSelect } from "@/components/operations/teacher-search-select";
import { PageHeader } from "@/components/layout/page-header";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OperationsOptions, SchoolClass } from "@/lib/data/types";
import {
  CLASS_TIME_PERIODS,
  CLASS_TIME_PERIOD_LABELS,
  WEEKDAYS,
  deriveTimePeriodFromTime,
  formatClassTimeSlot,
  formatTimeAmPm,
  getWeekdayLabel,
  normalizeSessionTimeTo24h,
  type ClassTimePeriod,
} from "@/lib/domain/classes";
import { cn } from "@/lib/utils";

export interface ScheduleWorkspaceProps {
  classes: SchoolClass[];
  options: OperationsOptions;
}

interface ScheduleEntry {
  key: string;
  dayOfWeek: number;
  classItem: SchoolClass;
  teacherId: string | null;
  teacherName: string;
  time24h: string; // "HH:mm" or ""
  timeDisplay: string; // e.g. "6:30 PM" or "Unscheduled"
  timePeriod: ClassTimePeriod | null;
  isConflict: boolean;
}

interface ConflictSummary {
  dayOfWeek: number;
  timeDisplay: string;
  teacherName: string;
  classNames: string[];
}

interface ClassCardTheme {
  card: string;
  title: string;
  badge: string;
  dot: string;
}

const CLASS_CARD_THEMES: ClassCardTheme[] = [
  {
    card: "border-indigo-200 border-t-[3px] border-t-indigo-600 bg-indigo-50/45 hover:bg-indigo-50/85",
    title: "text-indigo-950",
    badge: "border-indigo-200 bg-indigo-100/80 text-indigo-800",
    dot: "bg-indigo-600",
  },
  {
    card: "border-emerald-200 border-t-[3px] border-t-emerald-500 bg-emerald-50/45 hover:bg-emerald-50/85",
    title: "text-emerald-950",
    badge: "border-emerald-200 bg-emerald-100/80 text-emerald-800",
    dot: "bg-emerald-500",
  },
  {
    card: "border-amber-200 border-t-[3px] border-t-amber-500 bg-amber-50/45 hover:bg-amber-50/85",
    title: "text-amber-950",
    badge: "border-amber-200 bg-amber-100/80 text-amber-800",
    dot: "bg-amber-500",
  },
  {
    card: "border-sky-200 border-t-[3px] border-t-sky-500 bg-sky-50/45 hover:bg-sky-50/85",
    title: "text-sky-950",
    badge: "border-sky-200 bg-sky-100/80 text-sky-800",
    dot: "bg-sky-500",
  },
  {
    card: "border-violet-200 border-t-[3px] border-t-violet-500 bg-violet-50/45 hover:bg-violet-50/85",
    title: "text-violet-950",
    badge: "border-violet-200 bg-violet-100/80 text-violet-800",
    dot: "bg-violet-500",
  },
  {
    card: "border-teal-200 border-t-[3px] border-t-teal-500 bg-teal-50/45 hover:bg-teal-50/85",
    title: "text-teal-950",
    badge: "border-teal-200 bg-teal-100/80 text-teal-800",
    dot: "bg-teal-500",
  },
  {
    card: "border-orange-200 border-t-[3px] border-t-orange-500 bg-orange-50/45 hover:bg-orange-50/85",
    title: "text-orange-950",
    badge: "border-orange-200 bg-orange-100/80 text-orange-800",
    dot: "bg-orange-500",
  },
];

function subscribeMobileMedia(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getMobileMediaSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(max-width: 767px)").matches;
}

function getMobileMediaServerSnapshot(): boolean {
  return false;
}

export function ScheduleWorkspace({
  classes,
  options,
}: ScheduleWorkspaceProps) {
  const [viewChoice, setViewChoice] = React.useState<"calendar" | "list" | null>(
    null
  );
  const isMobileViewport = React.useSyncExternalStore(
    subscribeMobileMedia,
    getMobileMediaSnapshot,
    getMobileMediaServerSnapshot
  );
  const viewMode = viewChoice ?? (isMobileViewport ? "list" : "calendar");
  const [dayFilter, setDayFilter] = React.useState<string>("all");
  const [teacherFilter, setTeacherFilter] = React.useState<string | null>(null);
  const [periodFilter, setPeriodFilter] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [selectedEntry, setSelectedEntry] =
    React.useState<ScheduleEntry | null>(null);

  const activeClasses = React.useMemo(
    () => classes.filter((c) => c.isActive),
    [classes]
  );

  // Assign a consistent color theme per class across all days of the week
  const classThemeMap = React.useMemo(() => {
    const sorted = [...activeClasses].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const map = new Map<string, ClassCardTheme>();
    sorted.forEach((cls, idx) => {
      map.set(cls.id, CLASS_CARD_THEMES[idx % CLASS_CARD_THEMES.length]);
    });
    return map;
  }, [activeClasses]);

  // Compute teacher conflicts across ALL active classes (even if filtered)
  const { conflictKeys, allConflicts } = React.useMemo(() => {
    const byBucket = new Map<
      string,
      Array<{
        classId: string;
        className: string;
        dayOfWeek: number;
        time24h: string;
        teacherId: string;
        teacherName: string;
      }>
    >();

    for (const cls of activeClasses) {
      for (const slot of cls.schedules) {
        if (!slot.teacherId) continue;
        const time24h =
          normalizeSessionTimeTo24h(slot.sessionTime || cls.sessionTime) || "";
        if (!time24h) continue;
        const bucketKey = `${slot.dayOfWeek}::${time24h}::${slot.teacherId}`;
        const list = byBucket.get(bucketKey) ?? [];
        list.push({
          classId: cls.id,
          className: cls.name,
          dayOfWeek: slot.dayOfWeek,
          time24h,
          teacherId: slot.teacherId,
          teacherName: slot.teacherName,
        });
        byBucket.set(bucketKey, list);
      }
    }

    const flagged = new Set<string>();
    const summaries: ConflictSummary[] = [];

    for (const items of byBucket.values()) {
      if (items.length > 1) {
        for (const item of items) {
          flagged.add(`${item.dayOfWeek}::${item.classId}`);
        }
        summaries.push({
          dayOfWeek: items[0].dayOfWeek,
          timeDisplay: formatTimeAmPm(items[0].time24h),
          teacherName: items[0].teacherName,
          classNames: items.map((i) => i.className),
        });
      }
    }

    return { conflictKeys: flagged, allConflicts: summaries };
  }, [activeClasses]);

  const visibleDays = React.useMemo(
    () =>
      WEEKDAYS.filter(
        (d) => dayFilter === "all" || String(d.value) === dayFilter
      ),
    [dayFilter]
  );

  const slotsByDay = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleDays.map((day) => {
      const entries: ScheduleEntry[] = activeClasses
        .flatMap((cls): ScheduleEntry[] => {
          const matchingSlot = cls.schedules.find(
            (s) => s.dayOfWeek === day.value
          );
          if (!matchingSlot) return [];

          const slotTime24h =
            normalizeSessionTimeTo24h(
              matchingSlot.sessionTime || cls.sessionTime
            ) || "";
          const slotPeriod =
            deriveTimePeriodFromTime(slotTime24h) ??
            matchingSlot.timePeriod ??
            cls.timePeriod ??
            null;

          if (periodFilter !== "all" && slotPeriod !== periodFilter) {
            return [];
          }
          if (teacherFilter && matchingSlot.teacherId !== teacherFilter) {
            return [];
          }
          if (q) {
            const hit =
              cls.name.toLowerCase().includes(q) ||
              matchingSlot.teacherName.toLowerCase().includes(q) ||
              (cls.individualLearnerName ?? "").toLowerCase().includes(q);
            if (!hit) return [];
          }

          return [
            {
              key: `${day.value}::${cls.id}`,
              dayOfWeek: day.value,
              classItem: cls,
              teacherId: matchingSlot.teacherId,
              teacherName: matchingSlot.teacherName,
              time24h: slotTime24h,
              timeDisplay: slotTime24h
                ? formatTimeAmPm(slotTime24h)
                : "Unscheduled",
              timePeriod: slotPeriod,
              isConflict: conflictKeys.has(`${day.value}::${cls.id}`),
            },
          ];
        })
        .sort((a, b) => {
          if (a.time24h && !b.time24h) return -1;
          if (!a.time24h && b.time24h) return 1;
          const tCmp = a.time24h.localeCompare(b.time24h);
          if (tCmp !== 0) return tCmp;
          return a.classItem.name.localeCompare(b.classItem.name);
        });

      return { day, entries };
    });
  }, [
    visibleDays,
    activeClasses,
    periodFilter,
    teacherFilter,
    search,
    conflictKeys,
  ]);

  const totalVisibleEntries = slotsByDay.reduce(
    (sum, g) => sum + g.entries.length,
    0
  );

  // Build sorted distinct hour rows for Calendar view ("Uniquement les heures")
  const calendarTimeRows = React.useMemo(() => {
    const timeSet = new Set<string>();
    for (const group of slotsByDay) {
      for (const entry of group.entries) {
        timeSet.add(entry.time24h);
      }
    }
    const sortedTimes = Array.from(timeSet).sort((a, b) => {
      if (a && !b) return -1;
      if (!a && b) return 1;
      return a.localeCompare(b);
    });

    return sortedTimes.map((time24h) => {
      const cells = slotsByDay.map(({ day, entries }) => ({
        day,
        entries: entries.filter((e) => e.time24h === time24h),
      }));
      return {
        time24h,
        label: time24h ? formatTimeAmPm(time24h) : "Unscheduled",
        cells,
      };
    });
  }, [slotsByDay]);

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
        title="Class Schedule"
        description="Weekly cohorts, 1-on-1 classes, teachers, and AM/PM time slots."
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            {/* Calendar / List switcher */}
            <div
              role="group"
              aria-label="Schedule display mode"
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-card"
            >
              <button
                type="button"
                aria-pressed={viewMode === "calendar"}
                onClick={() => setViewChoice("calendar")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  viewMode === "calendar"
                    ? "bg-brand text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Calendar
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewChoice("list")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  viewMode === "list"
                    ? "bg-brand text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
            </div>

            <Link
              href="/operations/attendance"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <CalendarCheck
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              Attendance
            </Link>
            <Link
              href="/operations/classes"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <GraduationCap
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              Manage Classes
            </Link>
          </div>
        }
      />

      {/* Teacher double-booking alert */}
      {allConflicts.length > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {allConflicts.length}{" "}
              {allConflicts.length === 1
                ? "teacher scheduling conflict detected"
                : "teacher scheduling conflicts detected"}
            </p>
            <p className="text-rose-700">
              {allConflicts
                .map(
                  (c) =>
                    `${c.teacherName} on ${getWeekdayLabel(c.dayOfWeek)} at ${c.timeDisplay} (${c.classNames.join(", ")})`
                )
                .join(" · ")}
            </p>
          </div>
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search class or teacher"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search class, learner, or teacher..."
              className="pl-9 pr-9"
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <Select value={dayFilter} onValueChange={setDayFilter}>
            <SelectTrigger aria-label="Filter by day">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All days (Mon – Sun)</SelectItem>
              {WEEKDAYS.map((d) => (
                <SelectItem key={d.value} value={String(d.value)}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={periodFilter} onValueChange={setPeriodFilter}>
            <SelectTrigger aria-label="Filter by time period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time periods</SelectItem>
              {CLASS_TIME_PERIODS.map((p) => (
                <SelectItem key={p} value={p}>
                  {CLASS_TIME_PERIOD_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <TeacherSearchSelect
            value={teacherFilter}
            onValueChange={setTeacherFilter}
            teachers={options.teachers}
            placeholder="All teachers"
            emptyOptionLabel="All teachers"
          />
        </div>
      </section>

      {totalVisibleEntries === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-card">
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
            title="No scheduled classes found"
            description="Create classes and assign their weekly days, AM/PM times, and teachers in Operations → Classes."
          />
        </div>
      ) : viewMode === "calendar" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className="w-28 border-r border-slate-200 px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Time
                  </th>
                  {slotsByDay.map(({ day, entries }) => (
                    <th
                      key={day.value}
                      title={day.label}
                      className="border-r border-slate-200 px-2.5 py-3 text-center last:border-r-0"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                          {day.shortLabel}
                        </span>
                        <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                          {entries.length}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {calendarTimeRows.map((row) => (
                  <tr key={row.time24h || "unscheduled"} className="align-top">
                    <th
                      scope="row"
                      className="border-r border-slate-200 bg-slate-50/50 px-3 py-3 text-left font-mono text-xs font-semibold text-slate-700"
                    >
                      {row.label}
                    </th>
                    {row.cells.map(({ day, entries }) => (
                      <td
                        key={`${row.time24h}-${day.value}`}
                        className="border-r border-slate-100 p-2 last:border-r-0"
                      >
                        {entries.length === 0 ? (
                          <div className="min-h-[44px]" />
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {entries.map((entry) => {
                              const theme =
                                classThemeMap.get(entry.classItem.id) ??
                                CLASS_CARD_THEMES[0];
                              return (
                                <button
                                  key={entry.key}
                                  type="button"
                                  onClick={() => setSelectedEntry(entry)}
                                  title={`${entry.classItem.name} · ${entry.timeDisplay} · ${entry.teacherName}`}
                                  className={cn(
                                    "w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand",
                                    theme.card,
                                    entry.isConflict && "ring-2 ring-rose-400"
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span
                                      className={cn(
                                        "truncate text-xs font-semibold",
                                        theme.title
                                      )}
                                    >
                                      {entry.classItem.name}
                                    </span>
                                    {entry.isConflict ? (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-100 px-1 py-0.5 text-[9px] font-semibold text-rose-700">
                                        <AlertTriangle
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                        Conflict
                                      </span>
                                    ) : entry.classItem.cefrLevel ? (
                                      <span
                                        className={cn(
                                          "shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                          theme.badge
                                        )}
                                      >
                                        {entry.classItem.cefrLevel}
                                      </span>
                                    ) : null}
                                  </div>

                                  <p className="mt-1 line-clamp-2 text-[11px] font-medium text-slate-700">
                                    {entry.teacherName}
                                  </p>

                                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                                    <span>
                                      {entry.classItem.isIndividual
                                        ? "1-on-1"
                                        : `${entry.classItem.enrolledLearners.length} learners`}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {slotsByDay.map(({ day, entries }) =>
            entries.length === 0 ? null : (
              <section
                key={day.value}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {day.label}
                  </h2>
                  <span className="font-mono text-xs text-slate-500">
                    {entries.length}{" "}
                    {entries.length === 1 ? "session" : "sessions"}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className={cn(
                        "flex w-full cursor-pointer flex-col gap-2 px-5 py-3.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between",
                        entry.isConflict
                          ? "bg-rose-50/40 hover:bg-rose-50/70"
                          : "hover:bg-slate-50"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-2.5 w-2.5 shrink-0 rounded-full",
                            (
                              classThemeMap.get(entry.classItem.id) ??
                              CLASS_CARD_THEMES[0]
                            ).dot
                          )}
                        />
                        <span className="font-semibold text-slate-900">
                          {entry.classItem.name}
                        </span>
                        {entry.classItem.cefrLevel ? (
                          <LevelBadge level={entry.classItem.cefrLevel} />
                        ) : null}
                        {entry.isConflict ? (
                          <Badge variant="danger">
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Teacher conflict
                          </Badge>
                        ) : null}
                        {entry.classItem.isIndividual ? (
                          <Badge variant="violet">
                            <User className="h-3 w-3" aria-hidden="true" />
                            Individual
                          </Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Users
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                            {entry.classItem.enrolledLearners.length} learners
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-mono text-slate-700">
                          <Clock
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          {formatClassTimeSlot(
                            entry.timePeriod,
                            entry.time24h
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-800">
                          <GraduationCap
                            className="h-3.5 w-3.5 text-brand"
                            aria-hidden="true"
                          />
                          {entry.teacherName}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )
          )}
        </div>
      )}

      {/* Session / Class detail dialog */}
      <Dialog
        open={Boolean(selectedEntry)}
        onOpenChange={(next) => {
          if (!next) setSelectedEntry(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>{selectedEntry?.classItem.name}</span>
              {selectedEntry?.classItem.cefrLevel ? (
                <LevelBadge level={selectedEntry.classItem.cefrLevel} />
              ) : null}
            </DialogTitle>
            <DialogDescription>
              {selectedEntry
                ? `${getWeekdayLabel(selectedEntry.dayOfWeek)} · ${formatClassTimeSlot(selectedEntry.timePeriod, selectedEntry.time24h)}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedEntry ? (
            <div className="mt-2 space-y-4">
              {selectedEntry.isConflict ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>{selectedEntry.teacherName}</strong> is assigned to
                    more than one class on{" "}
                    {getWeekdayLabel(selectedEntry.dayOfWeek)} at{" "}
                    {selectedEntry.timeDisplay}.
                  </span>
                </div>
              ) : null}

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Assigned teacher: </span>
                <span className="font-semibold text-slate-900">
                  {selectedEntry.teacherName}
                </span>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">
                  Members ({selectedEntry.classItem.enrolledLearners.length})
                </p>
                {selectedEntry.classItem.enrolledLearners.length > 0 ? (
                  <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                    {selectedEntry.classItem.enrolledLearners.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <Link
                          href={`/learners/${m.id}`}
                          className="font-medium text-slate-900 hover:text-brand hover:underline"
                        >
                          {m.fullName}
                        </Link>
                        <div className="flex items-center gap-1.5">
                          <LevelBadge level={m.englishLevel} />
                          <StatusBadge status={m.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                    No learners assigned yet.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter className="mt-4">
            <Link
              href="/operations/classes"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Manage in Classes
            </Link>
            <Button
              variant="primary"
              onClick={() => setSelectedEntry(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
