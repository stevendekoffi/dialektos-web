"use client";

import * as React from "react";
import { Check, Copy, Search, X } from "lucide-react";
import { toast } from "sonner";
import {
  createClassAction,
  updateClassAction,
} from "@/app/(staff)/operations/classes/actions";
import { TeacherSearchSelect } from "@/components/operations/teacher-search-select";
import { TimeAmPmSelect } from "@/components/operations/time-ampm-select";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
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
  CEFR_LEVELS,
  formatCefrLabel,
  type CefrLevel,
} from "@/lib/domain/cefr";
import {
  CLASS_TIME_PERIOD_LABELS,
  WEEKDAYS,
  deriveTimePeriodFromTime,
  formatTimeAmPm,
  normalizeSessionTimeTo24h,
} from "@/lib/domain/classes";
import { cn } from "@/lib/utils";

export interface ClassFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClass?: SchoolClass | null;
  options: OperationsOptions;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function ClassFormDrawer({
  open,
  onOpenChange,
  editingClass,
  options,
}: ClassFormDrawerProps) {
  const isEditing = Boolean(editingClass);

  const [name, setName] = React.useState("");
  const [isIndividual, setIsIndividual] = React.useState(false);
  const [individualLearnerId, setIndividualLearnerId] = React.useState<
    string | null
  >(null);
  const [learnerQuery, setLearnerQuery] = React.useState("");
  const [learnerListOpen, setLearnerListOpen] = React.useState(false);

  const [cefrLevel, setCefrLevel] = React.useState<CefrLevel | "">("");
  const [sessionsPerWeek, setSessionsPerWeek] = React.useState<string>("");
  const [isActive, setIsActive] = React.useState(true);

  // Map dayOfWeek (1..7) -> { teacherId, sessionTime (24h "HH:mm") }
  const [dayScheduleMap, setDayScheduleMap] = React.useState<
    Record<number, { teacherId: string | null; sessionTime: string }>
  >({});

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const drawerKey = open ? (editingClass?.id ?? "new") : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (drawerKey !== prevKey) {
    setPrevKey(drawerKey);
    if (open) {
      setServerError(null);
      setLearnerListOpen(false);
      if (editingClass) {
        setName(editingClass.name);
        setIsIndividual(editingClass.isIndividual);
        setIndividualLearnerId(editingClass.individualLearnerId);
        const matchedLearner = editingClass.individualLearnerId
          ? options.learners.find(
              (l) => l.id === editingClass.individualLearnerId
            )
          : null;
        setLearnerQuery(
          matchedLearner?.fullName ?? editingClass.individualLearnerName ?? ""
        );
        setCefrLevel(editingClass.cefrLevel ?? "");
        setSessionsPerWeek(String(editingClass.sessionsPerWeek));
        setIsActive(editingClass.isActive);
        const nextMap: Record<
          number,
          { teacherId: string | null; sessionTime: string }
        > = {};
        for (const s of editingClass.schedules) {
          const slotTime =
            normalizeSessionTimeTo24h(s.sessionTime || editingClass.sessionTime) ||
            s.sessionTime ||
            editingClass.sessionTime ||
            "";
          nextMap[s.dayOfWeek] = {
            teacherId: s.teacherId ?? null,
            sessionTime: slotTime,
          };
        }
        setDayScheduleMap(nextMap);
      } else {
        setName("");
        setIsIndividual(false);
        setIndividualLearnerId(null);
        setLearnerQuery("");
        setCefrLevel("");
        setSessionsPerWeek("");
        setIsActive(true);
        setDayScheduleMap({});
      }
    }
  }

  const matchingLearners = React.useMemo(() => {
    const q = normalizeSearch(learnerQuery);
    const list = !q
      ? options.learners
      : options.learners.filter((l) =>
          normalizeSearch(l.fullName).includes(q)
        );
    return list.slice(0, 25);
  }, [options.learners, learnerQuery]);

  const handleToggleDay = (dayVal: number, checked: boolean) => {
    setDayScheduleMap((prev) => {
      const next = { ...prev };
      if (checked) {
        if (!(dayVal in next)) {
          next[dayVal] = { teacherId: null, sessionTime: "" };
        }
      } else {
        delete next[dayVal];
      }
      return next;
    });
  };

  const handleSetDayTeacher = (dayVal: number, teacherId: string | null) => {
    setDayScheduleMap((prev) => ({
      ...prev,
      [dayVal]: {
        teacherId,
        sessionTime: prev[dayVal]?.sessionTime ?? "",
      },
    }));
  };

  const handleSetDayTime = (dayVal: number, next24h: string) => {
    setDayScheduleMap((prev) => ({
      ...prev,
      [dayVal]: {
        teacherId: prev[dayVal]?.teacherId ?? null,
        sessionTime: next24h,
      },
    }));
  };

  const handleApplyTimeToAllChecked = (sourceTime: string) => {
    if (!sourceTime) return;
    setDayScheduleMap((prev) => {
      const next: Record<
        number,
        { teacherId: string | null; sessionTime: string }
      > = {};
      for (const [k, slot] of Object.entries(prev)) {
        next[Number(k)] = {
          teacherId: slot.teacherId,
          sessionTime: sourceTime,
        };
      }
      return next;
    });
    toast.success(`Applied ${formatTimeAmPm(sourceTime)} to all checked days`);
  };

  const checkedDaysCount = Object.keys(dayScheduleMap).length;

  const handlePickLearner = (
    learner: OperationsOptions["learners"][number]
  ) => {
    setIndividualLearnerId(learner.id);
    setLearnerQuery(learner.fullName);
    setLearnerListOpen(false);
    if (!cefrLevel) {
      setCefrLevel(learner.englishLevel);
    }
    if (!name.trim()) {
      setName(`Individual — ${learner.fullName}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setServerError("Please enter a class name (e.g. A2C or B1A).");
      return;
    }
    if (isIndividual && !individualLearnerId) {
      setServerError("Please select the learner for this individual class.");
      return;
    }
    const parsedSessions = Number.parseInt(sessionsPerWeek, 10);
    if (!Number.isFinite(parsedSessions) || parsedSessions < 1 || parsedSessions > 7) {
      setServerError("Please select live sessions per week (1 to 7).");
      return;
    }

    setServerError(null);
    const schedules = Object.entries(dayScheduleMap)
      .map(([dayStr, slot]) => {
        const normalized =
          normalizeSessionTimeTo24h(slot.sessionTime) ||
          slot.sessionTime.trim();
        return {
          dayOfWeek: Number(dayStr),
          teacherId: slot.teacherId || null,
          sessionTime: normalized,
          timePeriod: deriveTimePeriodFromTime(normalized),
        };
      })
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

    const firstWithTime = schedules.find((s) => s.sessionTime);

    const payload = {
      name: name.trim(),
      isIndividual,
      individualLearnerId: isIndividual ? individualLearnerId : null,
      cefrLevel: cefrLevel || null,
      sessionsPerWeek: parsedSessions,
      timePeriod: firstWithTime?.timePeriod ?? null,
      sessionTime: firstWithTime?.sessionTime ?? "",
      isActive,
      schedules,
    };

    startTransition(async () => {
      const res =
        isEditing && editingClass
          ? await updateClassAction(editingClass.id, payload)
          : await createClassAction(payload);

      if (!res.ok) {
        setServerError(res.error);
        return;
      }

      toast.success(
        isEditing
          ? `Class ${res.data.name} updated`
          : `Class ${res.data.name} created`
      );
      onOpenChange(false);
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="sm:max-w-xl">
        <DrawerHeader>
          <DrawerTitle>
            {isEditing ? `Edit class: ${editingClass?.name}` : "Create Class"}
          </DrawerTitle>
          <DrawerDescription>
            Configure class name, optional CEFR level, live sessions per week,
            time slot, and weekly schedule by teacher.
          </DrawerDescription>
        </DrawerHeader>

        <form
          id="class-drawer-form"
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DrawerBody className="space-y-4">
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {serverError}
              </div>
            ) : null}

            {/* Individual class toggle */}
            <label
              htmlFor="class-individual-toggle"
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors",
                isIndividual
                  ? "border-brand/40 bg-brand/5"
                  : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/70"
              )}
            >
              <input
                id="class-individual-toggle"
                type="checkbox"
                checked={isIndividual}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsIndividual(checked);
                  if (!checked) {
                    setIndividualLearnerId(null);
                    setLearnerQuery("");
                  }
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              />
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Individual (1 learner class)
                </p>
                <p className="text-[11px] text-slate-500">
                  Enable to dedicate this class schedule to a single learner.
                </p>
              </div>
            </label>

            {isIndividual ? (
              <div className="relative">
                <label
                  htmlFor="class-individual-learner"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Learner <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="class-individual-learner"
                    type="text"
                    autoComplete="off"
                    value={learnerQuery}
                    placeholder="Type learner name..."
                    className="pl-8 pr-8"
                    onFocus={() => setLearnerListOpen(true)}
                    onBlur={() => setLearnerListOpen(false)}
                    onChange={(e) => {
                      setLearnerQuery(e.target.value);
                      setLearnerListOpen(true);
                      if (individualLearnerId) setIndividualLearnerId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setLearnerListOpen(false);
                    }}
                  />
                  {learnerQuery ? (
                    <button
                      type="button"
                      aria-label="Clear learner"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setIndividualLearnerId(null);
                        setLearnerQuery("");
                        setLearnerListOpen(false);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {learnerListOpen ? (
                  <div
                    role="listbox"
                    className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                  >
                    {matchingLearners.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-slate-500">
                        No matching learner found.
                      </p>
                    ) : (
                      matchingLearners.map((learner) => {
                        const isPicked = learner.id === individualLearnerId;
                        return (
                          <button
                            key={learner.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickLearner(learner);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs",
                              isPicked
                                ? "bg-brand/10 font-semibold text-brand"
                                : "text-slate-700 hover:bg-slate-100"
                            )}
                          >
                            <span className="truncate">{learner.fullName}</span>
                            <span className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                {learner.englishLevel}
                              </span>
                              {isPicked ? (
                                <Check
                                  className="h-3.5 w-3.5 text-brand"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="class-name"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Class name <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="class-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. A2C, B1A..."
                />
              </div>

              <div>
                <label
                  htmlFor="class-level"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  CEFR Level{" "}
                  <span className="font-normal text-slate-400">
                    (optional)
                  </span>
                </label>
                <Select
                  value={cefrLevel || "none"}
                  onValueChange={(val) =>
                    setCefrLevel(val === "none" ? "" : (val as CefrLevel))
                  }
                >
                  <SelectTrigger id="class-level">
                    <SelectValue placeholder="Not specified" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not specified</SelectItem>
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
                  htmlFor="class-sessions-week"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Live sessions / week <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={sessionsPerWeek}
                  onValueChange={setSessionsPerWeek}
                >
                  <SelectTrigger id="class-sessions-week">
                    <SelectValue placeholder="Select (1–7)" />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} {n === 1 ? "session" : "sessions"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Weekly Schedule (checked days + AM/PM time + searchable teacher per day) */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Schedule, Times &amp; Teachers
                </p>
                <p className="text-[11px] text-slate-500">
                  Check each session day, pick its AM/PM time (period auto-tags),
                  and assign the teacher.
                </p>
              </div>

              <div className="space-y-2">
                {WEEKDAYS.map((day) => {
                  const checked = day.value in dayScheduleMap;
                  const slot = dayScheduleMap[day.value];
                  const derivedPeriod = slot?.sessionTime
                    ? deriveTimePeriodFromTime(slot.sessionTime)
                    : null;

                  return (
                    <div
                      key={day.value}
                      className={cn(
                        "rounded-lg border px-3 py-2.5 transition-colors",
                        checked
                          ? "border-slate-300 bg-white"
                          : "border-slate-200/70 bg-white/60"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              handleToggleDay(day.value, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                          />
                          <span>{day.label}</span>
                        </label>

                        {checked && slot ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {derivedPeriod ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {CLASS_TIME_PERIOD_LABELS[derivedPeriod]}
                              </span>
                            ) : null}
                            {checkedDaysCount > 1 && slot.sessionTime ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyTimeToAllChecked(slot.sessionTime)
                                }
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand hover:bg-brand/5 hover:underline"
                              >
                                <Copy
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Apply {formatTimeAmPm(slot.sessionTime)} to all
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            No class
                          </span>
                        )}
                      </div>

                      {checked && slot ? (
                        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <TimeAmPmSelect
                            id={`class-day-time-${day.value}`}
                            value={slot.sessionTime}
                            onValueChange={(nextTime) =>
                              handleSetDayTime(day.value, nextTime)
                            }
                          />
                          <TeacherSearchSelect
                            id={`class-day-teacher-${day.value}`}
                            value={slot.teacherId}
                            onValueChange={(nextId) =>
                              handleSetDayTeacher(day.value, nextId)
                            }
                            teachers={options.teachers}
                            placeholder="Search & assign teacher..."
                            className="w-full flex-1"
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            {isEditing ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                />
                <span>Class is active</span>
              </label>
            ) : null}
          </DrawerBody>

          <DrawerFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending
                ? "Saving..."
                : isEditing
                  ? "Save Class"
                  : "Create Class"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
