"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Mail,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkMarkCheckinsAction,
  markCheckinAction,
  undoCheckinAction,
} from "@/app/(staff)/operations/check-ins/actions";
import { LevelBadge } from "@/components/learners/level-badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  CheckinBoardData,
  LearnerCheckinBoardItem,
} from "@/lib/data/types";
import { formatCheckinTimingLabel } from "@/lib/domain/checkins";
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

export interface CheckinsWorkspaceProps {
  data: CheckinBoardData;
  canWrite: boolean;
  canViewProfile: boolean;
  canViewProgressReport: boolean;
}

type CheckinTab = "due" | "30" | "60" | "90" | "completed";

export function CheckinsWorkspace({
  data,
  canWrite,
  canViewProfile,
  canViewProgressReport,
}: CheckinsWorkspaceProps) {
  const [activeTab, setActiveTab] = React.useState<CheckinTab>("due");
  const [search, setSearch] = React.useState("");

  // Mark Checked-in dialog state
  const [markingItem, setMarkingItem] =
    React.useState<LearnerCheckinBoardItem | null>(null);
  const [checkedInDate, setCheckedInDate] = React.useState(() =>
    getTodayIsoInParis()
  );
  const [note, setNote] = React.useState("");
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [bulkDialogOpen, setBulkDialogOpen] = React.useState(false);
  const [bulkCheckedInDate, setBulkCheckedInDate] = React.useState(() =>
    getTodayIsoInParis()
  );
  const [bulkNote, setBulkNote] = React.useState("");
  const [isPending, startTransition] = React.useTransition();
  const selectAllRef = React.useRef<HTMLInputElement>(null);

  const openMarkDialog = (item: LearnerCheckinBoardItem) => {
    setMarkingItem(item);
    setCheckedInDate(getTodayIsoInParis());
    setNote("");
  };

  const handleConfirmMark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!markingItem) return;

    startTransition(async () => {
      const res = await markCheckinAction({
        learnerId: markingItem.learnerId,
        subscriptionId: markingItem.subscriptionId,
        milestoneDay: markingItem.milestoneDay as 30 | 60 | 90 | 120 | 150 | 180,
        dueDate: markingItem.dueDate,
        checkedInDate,
        note,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${markingItem.milestoneDay}-day check-in marked for ${markingItem.learnerName}`
      );
      setMarkingItem(null);
    });
  };

  const handleUndo = (checkinId: string, learnerId: string, learnerName: string) => {
    startTransition(async () => {
      const res = await undoCheckinAction(checkinId, learnerId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Check-in reopened for ${learnerName}`);
    });
  };

  const query = search.trim().toLowerCase();

  const filteredDueItems = React.useMemo(() => {
    return data.dueItems.filter((item) => {
      if (activeTab === "30" && item.milestoneDay !== 30) return false;
      if (activeTab === "60" && item.milestoneDay !== 60) return false;
      if (activeTab === "90" && item.milestoneDay < 90) return false;
      if (!query) return true;
      return (
        item.learnerName.toLowerCase().includes(query) ||
        item.learnerEmail.toLowerCase().includes(query) ||
        (item.className ?? "").toLowerCase().includes(query) ||
        (item.teacherName ?? "").toLowerCase().includes(query)
      );
    });
  }, [data.dueItems, activeTab, query]);

  const filteredCompletedItems = React.useMemo(() => {
    return data.completedItems.filter((item) => {
      if (!query) return true;
      return (
        item.learnerName.toLowerCase().includes(query) ||
        item.learnerEmail.toLowerCase().includes(query) ||
        (item.className ?? "").toLowerCase().includes(query) ||
        (item.teacherName ?? "").toLowerCase().includes(query) ||
        item.note.toLowerCase().includes(query)
      );
    });
  }, [data.completedItems, query]);

  const getItemKey = (item: LearnerCheckinBoardItem) =>
    `${item.subscriptionId}::${item.milestoneDay}`;

  const selectedSet = React.useMemo(
    () => new Set(selectedKeys),
    [selectedKeys]
  );

  const selectedVisibleItems = React.useMemo(
    () => filteredDueItems.filter((item) => selectedSet.has(getItemKey(item))),
    [filteredDueItems, selectedSet]
  );

  const allVisibleSelected =
    filteredDueItems.length > 0 &&
    selectedVisibleItems.length === filteredDueItems.length;
  const someVisibleSelected =
    selectedVisibleItems.length > 0 && !allVisibleSelected;

  React.useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAllVisible = (checked: boolean) => {
    const visibleKeys = filteredDueItems.map(getItemKey);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const k of visibleKeys) {
        if (checked) next.add(k);
        else next.delete(k);
      }
      return Array.from(next);
    });
  };

  const toggleItemSelected = (key: string, checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return Array.from(next);
    });
  };

  const openBulkDialog = () => {
    if (selectedVisibleItems.length === 0) return;
    setBulkCheckedInDate(getTodayIsoInParis());
    setBulkNote("");
    setBulkDialogOpen(true);
  };

  const handleConfirmBulkMark = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedVisibleItems.length === 0) return;

    const targetItems = selectedVisibleItems.map((item) => ({
      learnerId: item.learnerId,
      subscriptionId: item.subscriptionId,
      milestoneDay: item.milestoneDay as 30 | 60 | 90 | 120 | 150 | 180,
      dueDate: item.dueDate,
    }));

    startTransition(async () => {
      const res = await bulkMarkCheckinsAction({
        items: targetItems,
        checkedInDate: bulkCheckedInDate,
        note: bulkNote,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Marked ${targetItems.length} ${targetItems.length === 1 ? "learner" : "learners"} as checked-in`
      );
      setSelectedKeys([]);
      setBulkDialogOpen(false);
    });
  };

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
        title="Check-ins"
        description="Track learner check-ins starting 3 days before each 30-day cycle milestone (shifted automatically by pause days) until completed."
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <Link
              href="/operations/attendance"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <CalendarCheck
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              Track Attendance
            </Link>
            <Link
              href="/operations/schedule"
              className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <CalendarDays
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              Schedule
            </Link>
          </div>
        }
      />

      {/* Tabs + Search */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "due", label: `All Due (${data.counts.dueTotal})` },
              { key: "30", label: `30-Day (${data.counts.milestone30})` },
              { key: "60", label: `60-Day (${data.counts.milestone60})` },
              { key: "90", label: `90-Day+ (${data.counts.milestone90Plus})` },
              {
                key: "completed",
                label: `Completed (last 7d · ${data.counts.completedTotal})`,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-brand text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            aria-label="Search check-ins"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner, class, or teacher..."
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
      </section>

      {/* Queue or Completed list */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {activeTab === "completed" ? (
          filteredCompletedItems.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
              title="No check-ins completed in the last 7 days"
              description="Recently completed check-ins appear here for 7 days so you can review or undo a recent entry if needed."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[780px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Learner</TableHead>
                    <TableHead>Milestone</TableHead>
                    <TableHead>Target Date</TableHead>
                    <TableHead>Checked-in On</TableHead>
                    <TableHead>Note &amp; Staff</TableHead>
                    {canWrite ? (
                      <TableHead className="w-[100px] text-right">
                        Undo
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompletedItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          {canViewProfile ? (
                            <Link
                              href={`/learners/${item.learnerId}`}
                              className="font-semibold text-slate-900 hover:text-brand hover:underline"
                            >
                              {item.learnerName}
                            </Link>
                          ) : (
                            <span className="font-semibold text-slate-900">
                              {item.learnerName}
                            </span>
                          )}
                          <LevelBadge level={item.englishLevel} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.className ?? "No class"} ·{" "}
                          {item.teacherName ?? "Unassigned teacher"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="success">
                          Day {item.milestoneDay}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {formatAppDate(item.dueDate)}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-medium text-emerald-700">
                        {formatAppDate(item.checkedInDate)}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-slate-600">
                        {item.note ? (
                          <p className="line-clamp-2 text-slate-800">
                            {item.note}
                          </p>
                        ) : (
                          <span className="text-slate-400">No note</span>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          By {item.actorName}
                        </p>
                      </TableCell>
                      {canWrite ? (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isPending}
                            onClick={() =>
                              handleUndo(
                                item.id,
                                item.learnerId,
                                item.learnerName
                              )
                            }
                          >
                            <RotateCcw
                              className="h-3.5 w-3.5 text-slate-500"
                              aria-hidden="true"
                            />
                            Undo
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : filteredDueItems.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
            title="All caught up!"
            description="No active learners currently have an uncompleted check-in within 3 days of their 30, 60, or 90-day milestone."
          />
        ) : (
          <div className="overflow-x-auto">
            {canWrite && selectedVisibleItems.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand/20 bg-brand/5 px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-800">
                  {selectedVisibleItems.length}{" "}
                  {selectedVisibleItems.length === 1
                    ? "learner selected"
                    : "learners selected"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedKeys([])}
                    disabled={isPending}
                  >
                    Clear selection
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={openBulkDialog}
                    disabled={isPending}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark selected as checked
                  </Button>
                </div>
              </div>
            ) : null}
            <Table className="min-w-[840px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {canWrite ? (
                    <TableHead className="w-[44px] pr-0">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label="Select all visible learners"
                        checked={allVisibleSelected}
                        onChange={(e) =>
                          toggleSelectAllVisible(e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                      />
                    </TableHead>
                  ) : null}
                  <TableHead>Learner</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Timing</TableHead>
                  <TableHead>Class &amp; Teacher</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDueItems.map((item) => {
                  const key = getItemKey(item);
                  const isSelected = selectedSet.has(key);
                  return (
                    <TableRow
                      key={`${item.subscriptionId}-${item.milestoneDay}`}
                      className={isSelected ? "bg-brand/[0.03]" : undefined}
                    >
                      {canWrite ? (
                        <TableCell className="pr-0">
                          <input
                            type="checkbox"
                            aria-label={`Select ${item.learnerName}`}
                            checked={isSelected}
                            onChange={(e) =>
                              toggleItemSelected(key, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                          />
                        </TableCell>
                      ) : null}
                      <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        {canViewProfile ? (
                          <Link
                            href={`/learners/${item.learnerId}`}
                            className="font-semibold text-slate-900 hover:text-brand hover:underline"
                          >
                            {item.learnerName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {item.learnerName}
                          </span>
                        )}
                        <LevelBadge level={item.englishLevel} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Cycle start:{" "}
                        <span className="font-mono">
                          {formatAppDate(item.cycleStartDate)}
                        </span>
                        {item.cyclePauseDays > 0 ? (
                          <span className="ml-1.5 text-amber-700">
                            (+{item.cyclePauseDays}d pause shifted)
                          </span>
                        ) : null}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <Badge variant="neutral">
                          Day {item.milestoneDay}
                        </Badge>
                        <p className="font-mono text-xs text-slate-500">
                          Target: {formatAppDate(item.dueDate)}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.urgency === "overdue" ? (
                        <Badge variant="danger">
                          {formatCheckinTimingLabel(item.daysUntilDue)}
                        </Badge>
                      ) : item.urgency === "due_today" ? (
                        <Badge variant="violet">Due today</Badge>
                      ) : (
                        <Badge variant="warning">
                          {formatCheckinTimingLabel(item.daysUntilDue)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      <p className="font-medium text-slate-800">
                        {item.className ?? "No class"}
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        {item.teacherName ?? "Unassigned teacher"}
                      </p>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {item.learnerEmail ? (
                          <a
                            href={`mailto:${item.learnerEmail}`}
                            title={`Email ${item.learnerEmail}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Mail
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                            Mail
                          </a>
                        ) : null}
                        {canViewProgressReport ? (
                          <Link
                            href={`/learners/${item.learnerId}/report`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <BarChart3
                              className="h-3.5 w-3.5 text-brand"
                              aria-hidden="true"
                            />
                            Report
                          </Link>
                        ) : null}
                        {canWrite ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => openMarkDialog(item)}
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Mark Checked-in
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Mark Checked-in Dialog */}
      <Dialog
        open={Boolean(markingItem)}
        onOpenChange={(next) => {
          if (!next) setMarkingItem(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Record Day {markingItem?.milestoneDay} Check-in
            </DialogTitle>
            <DialogDescription>
              Confirm check-in with{" "}
              <span className="font-semibold text-slate-800">
                {markingItem?.learnerName}
              </span>{" "}
              (target{" "}
              {markingItem ? formatAppDate(markingItem.dueDate) : ""}).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmMark} className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="checkin-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Check-in date
              </label>
              <AppDateInput
                id="checkin-date"
                value={checkedInDate}
                onChange={setCheckedInDate}
              />
            </div>

            <div>
              <label
                htmlFor="checkin-note"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Check-in notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="checkin-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Key takeaways, feedback from learner, next focus..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setMarkingItem(null)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isPending}>
                {isPending ? "Saving..." : "Confirm Check-in"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Mark Selected as Checked Dialog (Variante A) */}
      <Dialog
        open={bulkDialogOpen}
        onOpenChange={(next) => {
          if (!next) setBulkDialogOpen(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Mark {selectedVisibleItems.length}{" "}
              {selectedVisibleItems.length === 1 ? "learner" : "learners"} as
              checked
            </DialogTitle>
            <DialogDescription>
              Confirm bulk check-in for the selected{" "}
              {selectedVisibleItems.length}{" "}
              {selectedVisibleItems.length === 1 ? "milestone" : "milestones"}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmBulkMark} className="mt-3 space-y-4">
            <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700">
              <ul className="space-y-1">
                {selectedVisibleItems.map((item) => (
                  <li
                    key={getItemKey(item)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-slate-900">
                      {item.learnerName}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
                      Day {item.milestoneDay}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <label
                htmlFor="bulk-checkin-date"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Check-in date
              </label>
              <AppDateInput
                id="bulk-checkin-date"
                value={bulkCheckedInDate}
                onChange={setBulkCheckedInDate}
              />
            </div>

            <div>
              <label
                htmlFor="bulk-checkin-note"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Shared note{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="bulk-checkin-note"
                rows={3}
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="Optional note applied to selected check-ins..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setBulkDialogOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isPending}>
                {isPending ? "Saving..." : "Confirm Check-ins"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick link hint if profile is clickable */}
      {canViewProfile && data.counts.dueTotal > 0 ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Click any learner name above to inspect their profile before or after
          reaching out.
        </p>
      ) : null}
    </div>
  );
}
