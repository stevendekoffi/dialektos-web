"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  MessageSquareText,
  Mic,
  PhoneCall,
  Printer,
  Users,
} from "lucide-react";
import { LevelBadge } from "@/components/learners/level-badge";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import type {
  ConversationTrackMetrics,
  LearnerOverview,
  LearnerProgressReport,
} from "@/lib/data/types";
import { formatScoreValue, roundScore } from "@/lib/domain/operations";
import { formatAppDate } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";
import type { ProgressReportPreset } from "@/lib/validation/progress-report";

export interface LearnerProgressReportViewProps {
  learner: Pick<
    LearnerOverview,
    "id" | "fullName" | "email" | "status" | "englishLevel"
  >;
  report: LearnerProgressReport;
}

const PRESET_OPTIONS: Array<{
  value: Exclude<ProgressReportPreset, "custom">;
  label: string;
}> = [
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "180d", label: "Last 6 months" },
  { value: "all", label: "All time" },
];

function ConversationTrackCard({
  track,
}: {
  track: ConversationTrackMetrics;
}) {
  const delta =
    track.avgScore !== null && track.cohortAvgScore !== null
      ? roundScore(track.avgScore - track.cohortAvgScore)
      : null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card print:break-inside-avoid print:p-3 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 print:text-xs">
            {track.label}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 print:text-[11px]">
            {track.callCount} conversation{" "}
            {track.callCount === 1 ? "call" : "calls"}{" "}
            {track.gradedCount !== track.callCount
              ? `(${track.gradedCount} graded)`
              : "logged"}{" "}
            in timeframe
          </p>
        </div>

        <div className="text-right">
          <p className="font-mono text-2xl font-bold text-slate-900 print:text-lg">
            {formatScoreValue(track.avgScore)}
            <span className="text-sm font-medium text-slate-400 print:text-xs">
              {" "}
              / {track.maxScore}
            </span>
          </p>
          <p className="text-[11px] font-medium text-slate-500 print:text-[10px]">
            Average speaking score
          </p>
        </div>
      </div>

      {/* Cohort CEFR benchmark bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-xs print:mt-2 print:px-2.5 print:py-1.5 print:text-[11px]">
        <div className="flex items-center gap-2 text-slate-700">
          <Users className="h-4 w-4 text-slate-400 print:h-3.5 print:w-3.5" aria-hidden="true" />
          <span>
            Whole <span className="font-semibold">{track.cohortLevelLabel}</span>{" "}
            CEFR benchmark ({track.cohortCallCount}{" "}
            {track.cohortCallCount === 1 ? "call" : "calls"}):
          </span>
          <span className="font-mono font-semibold text-slate-900">
            {formatScoreValue(track.cohortAvgScore)} / {track.maxScore}
          </span>
        </div>

        {delta !== null ? (
          <Badge
            variant={delta > 0 ? "success" : delta < 0 ? "warning" : "neutral"}
          >
            {delta > 0 ? `+${delta}` : delta} pts vs {track.cohortLevelLabel}
          </Badge>
        ) : null}
      </div>

      {/* 4 Conversation criteria */}
      <div className="mt-5 space-y-3 print:mt-2 print:space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 print:text-[10px]">
          Average score per criteria (out of{" "}
          {track.maxScore === 10 ? "2.5" : "5"})
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-4 print:gap-2">
          {track.criteria.map((crit) => {
            const ratio =
              crit.avgScore !== null && crit.maxScore > 0
                ? Math.min(
                    100,
                    Math.max(0, (crit.avgScore / crit.maxScore) * 100)
                  )
                : 0;
            return (
              <div
                key={crit.key}
                className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 print:p-2"
              >
                <div className="flex items-center justify-between gap-1 text-xs print:text-[10px]">
                  <span className="truncate font-medium text-slate-700">
                    {crit.label}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-slate-900">
                    {formatScoreValue(crit.avgScore)} / {crit.maxScore}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 print:mt-1 print:h-1">
                  <div
                    className="h-full rounded-full bg-brand transition-all"
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LearnerProgressReportView({
  learner,
  report,
}: LearnerProgressReportViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { filters } = report;
  const [coachComment, setCoachComment] = React.useState("");
  const trimmedComment = coachComment.trim();

  const navigateWithParams = (next: {
    preset: ProgressReportPreset;
    from?: string;
    to?: string;
  }) => {
    const params = new URLSearchParams();
    params.set("preset", next.preset);
    if (next.preset === "custom" && next.from && next.to) {
      params.set("from", next.from);
      params.set("to", next.to);
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleDateChange = (bound: "from" | "to", value: string) => {
    const nextFrom = bound === "from" ? value : filters.from;
    const nextTo = bound === "to" ? value : filters.to;
    if (!nextFrom || !nextTo) return;
    navigateWithParams({
      preset: "custom",
      from: nextFrom,
      to: nextTo,
    });
  };

  const isLevelA =
    learner.englishLevel === "A1" || learner.englishLevel === "A2";
  const showDictation = isLevelA && report.dictation.callCount > 0;
  const showLast30Dictations =
    isLevelA && report.callsLast30Days.dictations > 0;
  const showTimeframeDictations =
    isLevelA && report.timeframeCalls.dictations > 0;

  const last30CallsDisplay = isLevelA
    ? report.callsLast30Days.total
    : report.callsLast30Days.conversations;
  const timeframeCallsDisplay = isLevelA
    ? report.timeframeCalls.total
    : report.timeframeCalls.conversations;

  const activeSingleTrack =
    report.trackA.callCount > 0 && report.trackB.callCount === 0
      ? report.trackA
      : report.trackB.callCount > 0 && report.trackA.callCount === 0
        ? report.trackB
        : isLevelA
          ? report.trackA
          : report.trackB;

  const cohortBenchmark = report.currentCohortBenchmark;

  return (
    <div className="space-y-6 print:space-y-2">
      <div className="flex items-center justify-between print:hidden">
        <Link
          href={`/learners/${learner.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to learner profile
        </Link>

        <Button
          type="button"
          variant="secondary"
          onClick={() => window.print()}
        >
          <Printer className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Print / PDF
        </Button>
      </div>

      {/* Report Header */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-card print:break-inside-avoid print:px-3.5 print:py-2.5 print:shadow-none">
        <div className="mb-2 hidden items-center justify-between border-b border-slate-100 pb-1.5 print:mb-1.5 print:flex print:pb-1">
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              viewBox="0 0 42 36"
              className="h-5 w-6 shrink-0"
            >
              <path
                fill="#002E9E"
                fillRule="evenodd"
                clipRule="evenodd"
                d="M2 3H16.5C24.784 3 31.5 9.716 31.5 18C31.5 26.284 24.784 33 16.5 33H2V3ZM8.5 8.8H16.2C21.281 8.8 25.4 12.919 25.4 18C25.4 23.081 21.281 27.2 16.2 27.2H13.1L8.9 30.8L9.9 27.2H8.5V8.8Z"
              />
              <circle cx="36" cy="9" r="3.8" fill="#E11D24" />
            </svg>
            <span className="text-xs font-semibold tracking-tight text-slate-900">
              Dialektos
            </span>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Learner Progress Report
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="print:hidden">
              <Avatar name={learner.fullName} size="lg" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl print:text-base">
                  {learner.fullName}
                </h1>
                <LevelBadge level={learner.englishLevel} />
              </div>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm print:mt-0.5 print:text-xs">
                Reporting period:{" "}
                <span className="font-mono font-medium text-slate-700">
                  {formatAppDate(filters.from)}
                </span>{" "}
                to{" "}
                <span className="font-mono font-medium text-slate-700">
                  {formatAppDate(filters.to)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Timeframe Controls */}
      <section
        aria-label="Report timeframe filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-card print:hidden"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_OPTIONS.map((opt) => {
              const active = filters.preset === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => navigateWithParams({ preset: opt.value })}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-brand text-brand-foreground shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="report-from"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                From date
              </label>
              <AppDateInput
                id="report-from"
                value={filters.from}
                onChange={(iso) => handleDateChange("from", iso)}
              />
            </div>
            <div>
              <label
                htmlFor="report-to"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                To date
              </label>
              <AppDateInput
                id="report-to"
                value={filters.to}
                onChange={(iso) => handleDateChange("to", iso)}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 print:gap-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card print:break-inside-avoid print:p-2.5 print:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Calls (Last 30 days)
            </span>
            <PhoneCall
              className="h-4 w-4 text-slate-400 print:hidden"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 print:mt-1 print:text-lg">
            {last30CallsDisplay}
          </p>
          <p className="mt-1 text-xs text-slate-500 print:text-[11px]">
            {report.callsLast30Days.conversations} Conversations
            {showLast30Dictations
              ? ` · ${report.callsLast30Days.dictations} Dictations`
              : ""}
          </p>
          {filters.preset !== "30d" ? (
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              In timeframe: {timeframeCallsDisplay} (
              {report.timeframeCalls.conversations} Conv.
              {showTimeframeDictations
                ? ` · ${report.timeframeCalls.dictations} Dict.`
                : ""}
              )
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card print:break-inside-avoid print:p-2.5 print:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Speaking Score (Calls)
            </span>
            <Mic
              className="h-4 w-4 text-brand print:hidden"
              aria-hidden="true"
            />
          </div>
          {report.hasTransitionedAcrossScales ? (
            <div className="mt-2 space-y-1 print:mt-1">
              <p className="font-mono text-base font-bold text-slate-900 print:text-sm">
                <span className="text-xs font-medium text-slate-500">
                  A1/A2:{" "}
                </span>
                {formatScoreValue(report.trackA.avgScore)} / 10{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({report.trackA.callCount})
                </span>
              </p>
              <p className="font-mono text-base font-bold text-slate-900 print:text-sm">
                <span className="text-xs font-medium text-slate-500">
                  B1–C1:{" "}
                </span>
                {formatScoreValue(report.trackB.avgScore)} / 20{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({report.trackB.callCount})
                </span>
              </p>
            </div>
          ) : (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 print:mt-1 print:text-lg">
                {formatScoreValue(activeSingleTrack.avgScore)}
                <span className="text-sm font-medium text-slate-400">
                  {" "}
                  / {activeSingleTrack.maxScore}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500 print:text-[11px]">
                Whole {cohortBenchmark.level} benchmark:{" "}
                <span className="font-mono font-semibold text-slate-700">
                  {formatScoreValue(cohortBenchmark.avgScore)} /{" "}
                  {cohortBenchmark.maxScore}
                </span>
              </p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card print:break-inside-avoid print:p-2.5 print:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Unit Tests Average
            </span>
            <ClipboardCheck
              className="h-4 w-4 text-emerald-600 print:hidden"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 print:mt-1 print:text-lg">
            {formatScoreValue(report.unitTests.avgScore)}
            <span className="text-sm font-medium text-slate-400"> / 50</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 print:text-[11px]">
            {report.unitTests.takenCount}{" "}
            {report.unitTests.takenCount === 1 ? "test taken" : "tests taken"} ·{" "}
            {report.unitTests.weakestTests.length} weak (≤ 30)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card print:break-inside-avoid print:p-2.5 print:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Workouts &amp; Week-end
            </span>
            <CalendarDays
              className="h-4 w-4 text-amber-600 print:hidden"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-4 print:mt-1 print:gap-3">
            <div>
              <span className="font-mono text-2xl font-bold text-slate-900 print:text-lg">
                {report.workoutsCount}
              </span>
              <span className="ml-1 text-xs text-slate-500 print:text-[11px]">
                Workouts
              </span>
            </div>
            <div>
              <span className="font-mono text-2xl font-bold text-slate-900 print:text-lg">
                {report.weekendActivitiesCount}
              </span>
              <span className="ml-1 text-xs text-slate-500 print:text-[11px]">
                Week-end
              </span>
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500 print:text-[11px]">
            Tracked over selected timeframe
          </p>
        </div>
      </div>

      {/* Live Sessions Attendance Bar (raw score; Excused merged into Absent) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-card print:break-inside-avoid print:px-3.5 print:py-2 print:shadow-none">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <CalendarCheck
            className="h-4 w-4 text-brand print:h-3.5 print:w-3.5"
            aria-hidden="true"
          />
          <span>Live Sessions Attendance</span>
          <span className="font-normal text-slate-400">
            (selected timeframe)
          </span>
        </div>

        {report.liveSessionsAttendance.totalSessions > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <span className="font-mono">
                {report.liveSessionsAttendance.attendedCount} /{" "}
                {report.liveSessionsAttendance.totalSessions}
              </span>{" "}
              attended
            </Badge>
            <Badge
              variant={
                report.liveSessionsAttendance.absentCount > 0
                  ? "danger"
                  : "neutral"
              }
            >
              <span className="font-mono">
                {report.liveSessionsAttendance.absentCount}
              </span>{" "}
              {report.liveSessionsAttendance.absentCount === 1
                ? "absence"
                : "absences"}
            </Badge>
          </div>
        ) : (
          <span className="text-xs text-slate-400">
            No live session attendance recorded in this timeframe
          </span>
        )}
      </div>

      {/* Conversation Speaking Breakdown */}
      {report.hasTransitionedAcrossScales ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-3">
          <ConversationTrackCard track={report.trackA} />
          <ConversationTrackCard track={report.trackB} />
        </div>
      ) : (
        <ConversationTrackCard track={activeSingleTrack} />
      )}

      {/* Dictation Calls Breakdown (ONLY for A1/A2 learners when > 0 dictations in timeframe) */}
      {showDictation ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card print:break-inside-avoid print:p-2.5 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <BookOpen
                  className="h-4 w-4 text-slate-400 print:hidden"
                  aria-hidden="true"
                />
                Dictation Calls
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {report.dictation.callCount} dictation{" "}
                {report.dictation.callCount === 1 ? "call" : "calls"} recorded
                in this timeframe ({report.timeframeCalls.conversations}{" "}
                conversation{" "}
                {report.timeframeCalls.conversations === 1 ? "call" : "calls"}).
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xl font-bold text-slate-900 print:text-lg">
                {formatScoreValue(report.dictation.avgScore)}
                <span className="text-sm font-medium text-slate-400">
                  {" "}
                  / 10
                </span>
              </p>
              <p className="text-[11px] font-medium text-slate-500">
                Dictation average
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 print:mt-2.5 print:grid-cols-2 print:gap-2">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 print:p-2">
              <p className="text-xs font-medium text-slate-600">
                Dictation (sub-score avg)
              </p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 print:text-base">
                {formatScoreValue(report.dictation.avgDictationScore)}{" "}
                <span className="text-xs font-normal text-slate-500">pts</span>
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 print:p-2">
              <p className="text-xs font-medium text-slate-600">
                Reading &amp; Pronunciation (sub-score avg)
              </p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 print:text-base">
                {formatScoreValue(
                  report.dictation.avgReadingPronunciationScore
                )}{" "}
                <span className="text-xs font-normal text-slate-500">pts</span>
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Weakest Unit Tests (<= 30 / 50) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card print:break-inside-avoid print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4 print:px-3.5 print:py-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <AlertTriangle
                className="h-4 w-4 text-rose-500 print:hidden"
                aria-hidden="true"
              />
              Unit Tests with Weakest Scores (≤ 30 / 50)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Unit tests scored 30 or lower during the selected timeframe (
              {report.unitTests.weakestTests.length} of{" "}
              {report.unitTests.takenCount} taken).
            </p>
          </div>
          <Badge variant="neutral">
            <Award className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Avg: {formatScoreValue(report.unitTests.avgScore)} / 50
          </Badge>
        </div>

        {report.unitTests.weakestTests.length === 0 ? (
          <div className="flex items-center gap-2.5 px-6 py-8 text-sm text-slate-600 print:px-4 print:py-4 print:text-xs">
            <CheckCircle2
              className="h-4 w-4 text-emerald-600"
              aria-hidden="true"
            />
            No unit tests scored 30 or below in this timeframe.
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[600px] text-left text-sm print:min-w-0 print:text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th
                    scope="col"
                    className="px-6 py-3 font-medium print:px-3 print:py-1.5"
                  >
                    Date
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 font-medium print:px-3 print:py-1.5"
                  >
                    Unit / Topic
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 font-medium print:px-3 print:py-1.5"
                  >
                    Level
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 font-medium print:px-3 print:py-1.5"
                  >
                    Teacher
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-right font-medium print:px-3 print:py-1.5"
                  >
                    Score
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.unitTests.weakestTests.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 print:break-inside-avoid"
                  >
                    <td className="px-6 py-3 font-mono text-xs text-slate-600 print:px-3 print:py-1.5">
                      {formatAppDate(item.actionDate)}
                    </td>
                    <td className="px-6 py-3 font-medium text-slate-900 print:px-3 print:py-1.5">
                      {item.topicComment || "Untitled Unit Test"}
                    </td>
                    <td className="px-6 py-3 print:px-3 print:py-1.5">
                      {item.cefrLevel ? (
                        <LevelBadge level={item.cefrLevel} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-slate-600 print:px-3 print:py-1.5">
                      {item.teacherName}
                    </td>
                    <td className="px-6 py-3 text-right print:px-3 print:py-1.5">
                      <Badge variant="danger">
                        <span className="font-mono">
                          {formatScoreValue(item.score)} / 50
                        </span>
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Coach Advice & Recommendations (on-screen typing box + print-only clean callout when filled) */}
      <section
        className={cn(
          "rounded-xl border border-slate-200 bg-white p-6 shadow-card print:break-inside-avoid print:p-3 print:shadow-none",
          !trimmedComment && "print:hidden"
        )}
      >
        <div className="print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="report-coach-comment"
              className="flex items-center gap-2 text-sm font-semibold text-slate-900"
            >
              <MessageSquareText
                className="h-4 w-4 text-brand"
                aria-hidden="true"
              />
              Coach Advice &amp; Recommendations
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">
                Optional — printed on exported PDF if filled
              </span>
              {coachComment ? (
                <button
                  type="button"
                  onClick={() => setCoachComment("")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <textarea
            id="report-coach-comment"
            rows={3}
            value={coachComment}
            onChange={(e) => setCoachComment(e.target.value)}
            placeholder="Write personalized feedback, trend observations, or next steps to include on the PDF..."
            className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </div>

        {trimmedComment ? (
          <div className="hidden print:block">
            <h2 className="text-xs font-semibold text-slate-900">
              Recommendations &amp; Next Steps
            </h2>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
              {trimmedComment}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
