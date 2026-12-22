"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { deleteClassAction } from "@/app/(staff)/operations/classes/actions";
import { LevelBadge } from "@/components/learners/level-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { ClassFormDrawer } from "@/components/operations/class-form-drawer";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { OperationsOptions, SchoolClass } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";
import {
  formatClassTimeSlot,
  formatTimeAmPm,
  getWeekdayShortLabel,
} from "@/lib/domain/classes";

export interface ClassesWorkspaceProps {
  classes: SchoolClass[];
  options: OperationsOptions;
  canWrite: boolean;
}

export function ClassesWorkspace({
  classes,
  options,
  canWrite,
}: ClassesWorkspaceProps) {
  const [search, setSearch] = React.useState("");
  const [levelFilter, setLevelFilter] = React.useState<string>("all");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "group" | "individual">("all");
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingClass, setEditingClass] = React.useState<SchoolClass | null>(null);
  const [viewingMembersClass, setViewingMembersClass] =
    React.useState<SchoolClass | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<SchoolClass | null>(
    null
  );
  const [isDeleting, startDeleteTransition] = React.useTransition();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      if (typeFilter === "group" && cls.isIndividual) return false;
      if (typeFilter === "individual" && !cls.isIndividual) return false;
      if (levelFilter !== "all" && cls.cefrLevel !== levelFilter) return false;
      if (q) {
        const hit =
          cls.name.toLowerCase().includes(q) ||
          (cls.individualLearnerName ?? "").toLowerCase().includes(q) ||
          cls.schedules.some((s) => s.teacherName.toLowerCase().includes(q)) ||
          cls.enrolledLearners.some((l) =>
            l.fullName.toLowerCase().includes(q)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [classes, search, levelFilter, typeFilter]);

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    startDeleteTransition(async () => {
      const res = await deleteClassAction(confirmDelete.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Class ${confirmDelete.name} deleted`);
      setConfirmDelete(null);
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
        title="Classes"
        description="Manage group cohorts (e.g. A2C, B1A) and 1-on-1 individual classes, weekly schedules, and teacher assignments."
        actions={
          <>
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
            {canWrite ? (
              <Button
                variant="primary"
                onClick={() => {
                  setEditingClass(null);
                  setDrawerOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Class
              </Button>
            ) : null}
          </>
        }
      />

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search classes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search class name, teacher, or learner..."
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

          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger aria-label="Filter by CEFR level">
              <SelectValue placeholder="All CEFR levels" />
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

          <Select
            value={typeFilter}
            onValueChange={(v) =>
              setTypeFilter(v as "all" | "group" | "individual")
            }
          >
            <SelectTrigger aria-label="Filter by class type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All class types</SelectItem>
              <SelectItem value="group">Group classes</SelectItem>
              <SelectItem value="individual">Individual (1-on-1)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      {/* Classes list */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
            title={
              classes.length === 0
                ? "No classes created yet"
                : "No classes match your filters"
            }
            description={
              classes.length === 0
                ? "Create your first class cohort or 1-on-1 schedule to assign learners and streamline attendance."
                : "Adjust your search query or filters to see classes."
            }
            action={
              classes.length === 0 && canWrite ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingClass(null);
                    setDrawerOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Class
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Class</TableHead>
                  <TableHead>CEFR Level</TableHead>
                  <TableHead>Sessions / Wk</TableHead>
                  <TableHead>Time Slot</TableHead>
                  <TableHead>Schedule &amp; Teachers</TableHead>
                  <TableHead>Members</TableHead>
                  {canWrite ? (
                    <TableHead className="w-[100px] text-right">
                      Actions
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((cls) => (
                  <TableRow key={cls.id}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {cls.name}
                        </span>
                        {cls.isIndividual ? (
                          <Badge variant="violet">
                            <User className="h-3 w-3" aria-hidden="true" />
                            Individual
                          </Badge>
                        ) : null}
                        {!cls.isActive ? (
                          <Badge variant="neutral">Inactive</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {cls.cefrLevel ? (
                        <LevelBadge level={cls.cefrLevel} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-700">
                      {cls.sessionsPerWeek} / week
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {(() => {
                        const uniqueTimes = Array.from(
                          new Set(
                            cls.schedules
                              .map((s) => formatTimeAmPm(s.sessionTime))
                              .filter(Boolean)
                          )
                        );
                        if (uniqueTimes.length > 1) {
                          return (
                            <span className="font-medium text-slate-700">
                              Varies by day
                            </span>
                          );
                        }
                        return formatClassTimeSlot(
                          cls.timePeriod,
                          cls.schedules.find((s) => s.sessionTime)?.sessionTime ??
                            cls.sessionTime
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      {cls.schedules.length === 0 ? (
                        <span className="text-xs text-slate-400">
                          No days scheduled
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {cls.schedules.map((slot) => {
                            const formattedTime = formatTimeAmPm(
                              slot.sessionTime
                            );
                            return (
                              <span
                                key={slot.dayOfWeek}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                              >
                                <span className="font-semibold">
                                  {getWeekdayShortLabel(slot.dayOfWeek)}
                                </span>
                                {formattedTime ? (
                                  <span className="font-mono text-[10px] text-slate-500">
                                    {formattedTime}
                                  </span>
                                ) : null}
                                <span className="text-slate-400">·</span>
                                <span>{slot.teacherName}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setViewingMembersClass(cls)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-brand"
                      >
                        <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {cls.enrolledLearners.length}{" "}
                        {cls.enrolledLearners.length === 1
                          ? "learner"
                          : "learners"}
                      </button>
                    </TableCell>
                    {canWrite ? (
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Edit ${cls.name}`}
                            onClick={() => {
                              setEditingClass(cls);
                              setDrawerOpen(true);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${cls.name}`}
                            onClick={() => setConfirmDelete(cls)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-rose-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <ClassFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        editingClass={editingClass}
        options={options}
      />

      {/* Members modal */}
      <Dialog
        open={Boolean(viewingMembersClass)}
        onOpenChange={(next) => {
          if (!next) setViewingMembersClass(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{viewingMembersClass?.name} — Members</DialogTitle>
            <DialogDescription>
              Learners currently assigned to this class.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-3 max-h-72 overflow-y-auto">
            {viewingMembersClass &&
            viewingMembersClass.enrolledLearners.length > 0 ? (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {viewingMembersClass.enrolledLearners.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <Link
                      href={`/learners/${member.id}`}
                      className="font-medium text-slate-900 hover:text-brand hover:underline"
                    >
                      {member.fullName}
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <LevelBadge level={member.englishLevel} />
                      <StatusBadge status={member.status} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                No learners assigned to this class yet. Assign it in Add / Edit
                Learner.
              </p>
            )}
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="primary"
              onClick={() => setViewingMembersClass(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={Boolean(confirmDelete)}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete class {confirmDelete?.name}?</DialogTitle>
            <DialogDescription>
              Learners assigned to this class will become unassigned, while
              existing attendance history remains intact.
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
              {isDeleting ? "Deleting..." : "Delete class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
