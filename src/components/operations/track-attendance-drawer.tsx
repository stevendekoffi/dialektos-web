"use client";

import * as React from "react";
import { Check, Plus, Search, Trash2, User, Users, X } from "lucide-react";
import { toast } from "sonner";
import {
  createAttendanceAction,
  updateAttendanceAction,
} from "@/app/(staff)/operations/attendance/actions";
import { LevelBadge } from "@/components/learners/level-badge";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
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
import type {
  LiveSessionAttendance,
  OperationsOptions,
  SchoolClass,
} from "@/lib/data/types";
import {
  CEFR_LEVELS,
  formatCefrLabel,
  type CefrLevel,
} from "@/lib/domain/cefr";
import { cn } from "@/lib/utils";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  type AttendanceStatus,
} from "@/lib/validation/attendance";

export interface TrackAttendanceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session?: LiveSessionAttendance | null;
  options: OperationsOptions;
  classes?: SchoolClass[];
}

interface RosterRow {
  learnerId: string;
  learnerName: string;
  learnerLevel: CefrLevel | null;
  status: AttendanceStatus | null;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function TrackAttendanceDrawer({
  open,
  onOpenChange,
  session,
  options,
  classes = [],
}: TrackAttendanceDrawerProps) {
  const isEditing = Boolean(session);

  const [sessionDate, setSessionDate] = React.useState("");
  const [isIndividual, setIsIndividual] = React.useState(false);
  const [selectedClassId, setSelectedClassId] = React.useState("");
  const [cefrLevel, setCefrLevel] = React.useState<CefrLevel | "">("");
  const [classLabel, setClassLabel] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [ownerQuery, setOwnerQuery] = React.useState("");
  const [ownerListOpen, setOwnerListOpen] = React.useState(false);

  // Group class roster state
  const [roster, setRoster] = React.useState<RosterRow[]>([]);
  const [rosterSearch, setRosterSearch] = React.useState("");
  const [extraLearnerQuery, setExtraLearnerQuery] = React.useState("");
  const [extraLearnerListOpen, setExtraLearnerListOpen] = React.useState(false);

  // Individual 1-on-1 session state
  const [individualQuery, setIndividualQuery] = React.useState("");
  const [individualListOpen, setIndividualListOpen] = React.useState(false);
  const [selectedIndividual, setSelectedIndividual] = React.useState<{
    id: string;
    fullName: string;
    englishLevel: CefrLevel;
  } | null>(null);
  const [individualStatus, setIndividualStatus] =
    React.useState<AttendanceStatus | null>(null);

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const drawerKey = open ? (session?.id ?? "new") : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (drawerKey !== prevKey) {
    setPrevKey(drawerKey);
    if (open) {
      setServerError(null);
      setOwnerListOpen(false);
      setExtraLearnerListOpen(false);
      setIndividualListOpen(false);
      setRosterSearch("");
      setExtraLearnerQuery("");

      if (session) {
        const looksIndividual =
          session.entries.length === 1 &&
          session.classLabel.startsWith("Individual");
        setSessionDate(session.sessionDate);
        setIsIndividual(looksIndividual);
        setSelectedClassId(session.classId ?? "");
        setCefrLevel(session.cefrLevel);
        setClassLabel(session.classLabel);
        setTopic(session.topic);
        setTeacherId(session.teacherId ?? "");
        const matchedTeacher = session.teacherId
          ? options.teachers.find((t) => t.id === session.teacherId)
          : null;
        setOwnerQuery(
          matchedTeacher?.fullName ??
            (session.teacherId ? session.teacherName : "")
        );

        if (looksIndividual) {
          const single = session.entries[0];
          const matchedLearner = options.learners.find(
            (l) => l.id === single.learnerId
          );
          setSelectedIndividual({
            id: single.learnerId,
            fullName: matchedLearner?.fullName ?? single.learnerName,
            englishLevel: matchedLearner?.englishLevel ?? session.cefrLevel,
          });
          setIndividualQuery(matchedLearner?.fullName ?? single.learnerName);
          setIndividualStatus(single.status);
          setRoster([]);
        } else {
          setSelectedIndividual(null);
          setIndividualQuery("");
          setIndividualStatus(null);
          setRoster(
            session.entries.map((e) => {
              const matched = options.learners.find((l) => l.id === e.learnerId);
              return {
                learnerId: e.learnerId,
                learnerName: e.learnerName,
                learnerLevel: matched?.englishLevel ?? null,
                status: e.status,
              };
            })
          );
        }
      } else {
        setSessionDate("");
        setIsIndividual(false);
        setSelectedClassId("");
        setCefrLevel("");
        setClassLabel("");
        setTopic("");
        setTeacherId("");
        setOwnerQuery("");
        setRoster([]);
        setSelectedIndividual(null);
        setIndividualQuery("");
        setIndividualStatus(null);
      }
    }
  }

  const matchingTeachers = React.useMemo(() => {
    const q = normalizeSearch(ownerQuery);
    const list = !q
      ? options.teachers
      : options.teachers.filter((t) =>
          normalizeSearch(t.fullName).includes(q)
        );
    return list.slice(0, 25);
  }, [options.teachers, ownerQuery]);

  const matchingIndividualLearners = React.useMemo(() => {
    const q = normalizeSearch(individualQuery);
    const list = !q
      ? options.learners
      : options.learners.filter((l) =>
          normalizeSearch(l.fullName).includes(q)
        );
    return list.slice(0, 25);
  }, [options.learners, individualQuery]);

  const rosterIds = React.useMemo(
    () => new Set(roster.map((r) => r.learnerId)),
    [roster]
  );

  const extraLearnerCandidates = React.useMemo(() => {
    const q = normalizeSearch(extraLearnerQuery);
    return options.learners
      .filter((l) => !rosterIds.has(l.id))
      .filter((l) => !q || normalizeSearch(l.fullName).includes(q))
      .slice(0, 25);
  }, [options.learners, rosterIds, extraLearnerQuery]);

  const visibleRoster = React.useMemo(() => {
    const q = normalizeSearch(rosterSearch);
    if (!q) return roster;
    return roster.filter((r) => normalizeSearch(r.learnerName).includes(q));
  }, [roster, rosterSearch]);

  const activeGroupClasses = React.useMemo(
    () => classes.filter((c) => c.isActive && !c.isIndividual),
    [classes]
  );

  const handleToggleIndividual = (checked: boolean) => {
    setIsIndividual(checked);
    setSelectedClassId("");
    setServerError(null);
    if (checked) {
      setRoster([]);
      setCefrLevel(selectedIndividual?.englishLevel ?? "");
    } else {
      setSelectedIndividual(null);
      setIndividualQuery("");
      setIndividualStatus(null);
      setCefrLevel("");
    }
  };

  const handleClassChange = (nextVal: string) => {
    if (nextVal === "none") {
      setSelectedClassId("");
      return;
    }
    const picked = classes.find((c) => c.id === nextVal);
    if (!picked) {
      setSelectedClassId("");
      return;
    }
    setSelectedClassId(picked.id);
    setClassLabel(picked.name);
    if (picked.cefrLevel) {
      setCefrLevel(picked.cefrLevel);
    }
    const existingById = new Map(roster.map((r) => [r.learnerId, r.status]));
    const classMembers = picked.enrolledLearners
      .filter((l) => l.status === "active")
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map<RosterRow>((l) => ({
        learnerId: l.id,
        learnerName: l.fullName,
        learnerLevel: l.englishLevel,
        status: existingById.get(l.id) ?? null,
      }));
    setRoster(classMembers);
  };

  const handleLevelChange = (nextVal: string) => {
    const nextLevel = nextVal as CefrLevel;
    setCefrLevel(nextLevel);
    if (selectedClassId) {
      return;
    }
    const existingById = new Map(roster.map((r) => [r.learnerId, r.status]));
    const activeForLevel = options.learners
      .filter((l) => l.status === "active" && l.englishLevel === nextLevel)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map<RosterRow>((l) => ({
        learnerId: l.id,
        learnerName: l.fullName,
        learnerLevel: l.englishLevel,
        status: existingById.get(l.id) ?? null,
      }));
    setRoster(activeForLevel);
  };

  const handlePickIndividualLearner = (
    learner: OperationsOptions["learners"][number]
  ) => {
    setSelectedIndividual({
      id: learner.id,
      fullName: learner.fullName,
      englishLevel: learner.englishLevel,
    });
    setIndividualQuery(learner.fullName);
    setCefrLevel(learner.englishLevel);
    setIndividualListOpen(false);
  };

  const handleClearIndividualLearner = () => {
    setSelectedIndividual(null);
    setIndividualQuery("");
    setCefrLevel("");
    setIndividualStatus(null);
    setIndividualListOpen(false);
  };

  const handleSetLearnerStatus = (
    learnerId: string,
    status: AttendanceStatus
  ) => {
    setRoster((prev) =>
      prev.map((row) =>
        row.learnerId === learnerId ? { ...row, status } : row
      )
    );
  };

  const handleRemoveFromRoster = (learnerId: string) => {
    setRoster((prev) => prev.filter((row) => row.learnerId !== learnerId));
  };

  const handleAddExtraLearner = (
    learner: OperationsOptions["learners"][number]
  ) => {
    setRoster((prev) => {
      if (prev.some((r) => r.learnerId === learner.id)) return prev;
      return [
        ...prev,
        {
          learnerId: learner.id,
          learnerName: learner.fullName,
          learnerLevel: learner.englishLevel,
          status: null,
        },
      ];
    });
    setExtraLearnerQuery("");
    setExtraLearnerListOpen(false);
  };

  const handleMarkRemainingPresent = () => {
    setRoster((prev) =>
      prev.map((row) => ({
        ...row,
        status: row.status ?? "present",
      }))
    );
  };

  const unmarkedCount = roster.filter((r) => r.status === null).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
      setServerError("Please choose a valid session date.");
      return;
    }

    if (isIndividual) {
      if (!selectedIndividual) {
        setServerError("Please search and select the learner.");
        return;
      }
      if (!individualStatus) {
        setServerError(
          `Please mark ${selectedIndividual.fullName} as Present, Absent, or Excused.`
        );
        return;
      }

      setServerError(null);
      const payload = {
        sessionDate,
        classId: null,
        cefrLevel: selectedIndividual.englishLevel,
        classLabel: `Individual — ${selectedIndividual.fullName}`,
        topic,
        teacherId: teacherId || null,
        entries: [
          {
            learnerId: selectedIndividual.id,
            status: individualStatus,
          },
        ],
      };

      startTransition(async () => {
        const res =
          isEditing && session
            ? await updateAttendanceAction(session.id, payload)
            : await createAttendanceAction(payload);
        if (!res.ok) {
          setServerError(res.error);
          return;
        }
        toast.success(
          isEditing
            ? `Updated attendance for ${selectedIndividual.fullName}`
            : `Attendance recorded for ${selectedIndividual.fullName} (${ATTENDANCE_STATUS_LABELS[individualStatus]})`
        );
        onOpenChange(false);
      });
      return;
    }

    if (!cefrLevel) {
      setServerError("Please select the CEFR level for this live session.");
      return;
    }
    if (roster.length === 0) {
      setServerError("Please include at least one learner in the class roster.");
      return;
    }
    if (unmarkedCount > 0) {
      setServerError(
        `Please mark Present, Absent, or Excused for all ${roster.length} learners (${unmarkedCount} remaining).`
      );
      return;
    }

    setServerError(null);
    const payload = {
      sessionDate,
      classId: selectedClassId || null,
      cefrLevel,
      classLabel,
      topic,
      teacherId: teacherId || null,
      entries: roster.map((r) => ({
        learnerId: r.learnerId,
        status: r.status as AttendanceStatus,
      })),
    };

    startTransition(async () => {
      const res =
        isEditing && session
          ? await updateAttendanceAction(session.id, payload)
          : await createAttendanceAction(payload);

      if (!res.ok) {
        setServerError(res.error);
        return;
      }

      toast.success(
        isEditing
          ? `Updated attendance for ${res.data.classLabel || res.data.cefrLevel}`
          : `Attendance recorded (${res.data.presentCount} present, ${res.data.absentCount + res.data.excusedCount} absent/excused)`
      );
      onOpenChange(false);
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="sm:max-w-xl">
        <DrawerHeader>
          <DrawerTitle>
            {isEditing ? "Edit attendance sheet" : "Track Attendance"}
          </DrawerTitle>
          <DrawerDescription>
            Record group or 1-on-1 live session attendance (Present, Absent, or
            Excused).
          </DrawerDescription>
        </DrawerHeader>

        <form
          id="attendance-drawer-form"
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

            {/* Individual learner session toggle card */}
            <label
              htmlFor="att-individual-checkbox"
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors",
                isIndividual
                  ? "border-brand/40 bg-brand/5"
                  : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/70"
              )}
            >
              <input
                id="att-individual-checkbox"
                type="checkbox"
                checked={isIndividual}
                onChange={(e) => handleToggleIndividual(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  Individual learner session
                </p>
                <p className="text-[11px] text-slate-500">
                  Check for a 1-on-1 live session — simply search the learner
                  and their CEFR level fills in automatically.
                </p>
              </div>
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="att-date"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Session date <span className="text-rose-500">*</span>
                </label>
                <AppDateInput
                  id="att-date"
                  value={sessionDate}
                  onChange={setSessionDate}
                />
              </div>

              {!isIndividual ? (
                <div>
                  <label
                    htmlFor="att-level"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    CEFR Level <span className="text-rose-500">*</span>
                  </label>
                  <Select value={cefrLevel} onValueChange={handleLevelChange}>
                    <SelectTrigger id="att-level">
                      <SelectValue placeholder="Select CEFR level" />
                    </SelectTrigger>
                    <SelectContent>
                      {CEFR_LEVELS.map((lvl) => (
                        <SelectItem key={lvl} value={lvl}>
                          {formatCefrLabel(lvl)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="relative">
                  <label
                    htmlFor="att-owner-search"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Owner (Teacher)
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <Input
                      id="att-owner-search"
                      type="text"
                      autoComplete="off"
                      value={ownerQuery}
                      placeholder="Type teacher name..."
                      className="pl-8 pr-8"
                      onFocus={() => setOwnerListOpen(true)}
                      onBlur={() => setOwnerListOpen(false)}
                      onChange={(e) => {
                        setOwnerQuery(e.target.value);
                        setOwnerListOpen(true);
                        if (teacherId) setTeacherId("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setOwnerListOpen(false);
                      }}
                    />
                    {ownerQuery ? (
                      <button
                        type="button"
                        aria-label="Clear owner"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setTeacherId("");
                          setOwnerQuery("");
                          setOwnerListOpen(false);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  {ownerListOpen ? (
                    <div
                      role="listbox"
                      aria-label="Matching teachers"
                      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                    >
                      {matchingTeachers.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs text-slate-500">
                          No matching teacher found.
                        </p>
                      ) : (
                        matchingTeachers.map((teacher) => {
                          const isPicked = teacher.id === teacherId;
                          return (
                            <button
                              key={teacher.id}
                              type="button"
                              role="option"
                              aria-selected={isPicked}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setTeacherId(teacher.id);
                                setOwnerQuery(teacher.fullName);
                                setOwnerListOpen(false);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                                isPicked
                                  ? "bg-brand/10 font-semibold text-brand"
                                  : "text-slate-700 hover:bg-slate-100"
                              )}
                            >
                              <span className="truncate">
                                {teacher.fullName}
                              </span>
                              {isPicked ? (
                                <Check
                                  className="h-3.5 w-3.5 text-brand"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {!isIndividual ? (
              <div className="space-y-4">
                {activeGroupClasses.length > 0 ? (
                  <div>
                    <label
                      htmlFor="att-class-select"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      Class (optional)
                    </label>
                    <Select
                      value={selectedClassId || "none"}
                      onValueChange={handleClassChange}
                    >
                      <SelectTrigger id="att-class-select">
                        <SelectValue placeholder="None — load by CEFR level" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          None — load by CEFR level
                        </SelectItem>
                        {activeGroupClasses.map((cls) => (
                          <SelectItem key={cls.id} value={cls.id}>
                            {cls.name}
                            {cls.cefrLevel ? ` (${cls.cefrLevel})` : ""} ·{" "}
                            {cls.enrolledLearners.length} learners
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="att-class-label"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      Class / Group label
                    </label>
                    <Input
                      id="att-class-label"
                      value={classLabel}
                      onChange={(e) => setClassLabel(e.target.value)}
                      placeholder="e.g. A2A, B1C, A2 Mon/Wed..."
                    />
                  </div>

                  <div className="relative">
                    <label
                      htmlFor="att-owner-search"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      Owner (Teacher)
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <Input
                        id="att-owner-search"
                        type="text"
                        autoComplete="off"
                        value={ownerQuery}
                        placeholder="Type teacher name..."
                        className="pl-8 pr-8"
                        onFocus={() => setOwnerListOpen(true)}
                        onBlur={() => setOwnerListOpen(false)}
                        onChange={(e) => {
                          setOwnerQuery(e.target.value);
                          setOwnerListOpen(true);
                          if (teacherId) setTeacherId("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setOwnerListOpen(false);
                        }}
                      />
                      {ownerQuery ? (
                        <button
                          type="button"
                          aria-label="Clear owner"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setTeacherId("");
                            setOwnerQuery("");
                            setOwnerListOpen(false);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>

                    {ownerListOpen ? (
                      <div
                        role="listbox"
                        aria-label="Matching teachers"
                        className="absolute left-0 right-0 top-full z-30 mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                      >
                        {matchingTeachers.length === 0 ? (
                          <p className="px-2.5 py-2 text-xs text-slate-500">
                            No matching teacher found.
                          </p>
                        ) : (
                          matchingTeachers.map((teacher) => {
                            const isPicked = teacher.id === teacherId;
                            return (
                              <button
                                key={teacher.id}
                                type="button"
                                role="option"
                                aria-selected={isPicked}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setTeacherId(teacher.id);
                                  setOwnerQuery(teacher.fullName);
                                  setOwnerListOpen(false);
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                                  isPicked
                                    ? "bg-brand/10 font-semibold text-brand"
                                    : "text-slate-700 hover:bg-slate-100"
                                )}
                              >
                                <span className="truncate">
                                  {teacher.fullName}
                                </span>
                                {isPicked ? (
                                  <Check
                                    className="h-3.5 w-3.5 text-brand"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="att-topic"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Topic / Lesson (optional)
              </label>
              <Input
                id="att-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Reported Speech, Business Calls..."
              />
            </div>

            {isIndividual ? (
              /* Individual 1-on-1 Learner Picker + Attendance Mark */
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User
                      className="h-4 w-4 text-slate-500"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      Individual Learner <span className="text-rose-500">*</span>
                    </span>
                  </div>
                  {selectedIndividual ? (
                    <LevelBadge level={selectedIndividual.englishLevel} />
                  ) : null}
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="att-individual-learner-search"
                    type="text"
                    autoComplete="off"
                    value={individualQuery}
                    placeholder="Type learner name to search..."
                    className="bg-white pl-8 pr-8"
                    onFocus={() => setIndividualListOpen(true)}
                    onBlur={() => setIndividualListOpen(false)}
                    onChange={(e) => {
                      setIndividualQuery(e.target.value);
                      setIndividualListOpen(true);
                      if (selectedIndividual) {
                        setSelectedIndividual(null);
                        setCefrLevel("");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setIndividualListOpen(false);
                    }}
                  />
                  {individualQuery ? (
                    <button
                      type="button"
                      aria-label="Clear individual learner"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleClearIndividualLearner}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}

                  {individualListOpen ? (
                    <div
                      role="listbox"
                      aria-label="Matching learners"
                      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                    >
                      {matchingIndividualLearners.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs text-slate-500">
                          No matching learner found.
                        </p>
                      ) : (
                        matchingIndividualLearners.map((learner) => {
                          const isPicked =
                            selectedIndividual?.id === learner.id;
                          return (
                            <button
                              key={learner.id}
                              type="button"
                              role="option"
                              aria-selected={isPicked}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handlePickIndividualLearner(learner);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                                isPicked
                                  ? "bg-brand/10 font-semibold text-brand"
                                  : "text-slate-700 hover:bg-slate-100"
                              )}
                            >
                              <span className="truncate">
                                {learner.fullName}
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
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

                {selectedIndividual ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {selectedIndividual.fullName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        ({formatCefrLabel(selectedIndividual.englishLevel)})
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {ATTENDANCE_STATUSES.map((st) => {
                        const active = individualStatus === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setIndividualStatus(st)}
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                              active && st === "present"
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : active && st === "absent"
                                  ? "border-rose-600 bg-rose-600 text-white"
                                  : active && st === "excused"
                                    ? "border-amber-500 bg-amber-500 text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            {ATTENDANCE_STATUS_LABELS[st]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
                    Search and pick a learner above to set their CEFR level and
                    mark attendance.
                  </p>
                )}
              </div>
            ) : (
              /* Group Class Roster Roll Call */
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users
                      className="h-4 w-4 text-slate-500"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      Class Roster ({roster.length})
                    </span>
                  </div>
                  {roster.length > 0 && unmarkedCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleMarkRemainingPresent}
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Mark remaining Present ({unmarkedCount})
                    </button>
                  ) : null}
                </div>

                {!cefrLevel && !selectedClassId && roster.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                    Select a <strong>Class</strong> or <strong>CEFR Level</strong>{" "}
                    above to load active learners for attendance.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <Input
                          value={rosterSearch}
                          onChange={(e) => setRosterSearch(e.target.value)}
                          placeholder="Filter roster..."
                          className="h-8 bg-white pl-8 text-xs"
                        />
                      </div>

                      <div className="relative">
                        <Plus
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <Input
                          value={extraLearnerQuery}
                          onFocus={() => setExtraLearnerListOpen(true)}
                          onBlur={() => setExtraLearnerListOpen(false)}
                          onChange={(e) => {
                            setExtraLearnerQuery(e.target.value);
                            setExtraLearnerListOpen(true);
                          }}
                          placeholder="Add another learner..."
                          className="h-8 bg-white pl-8 text-xs"
                        />

                        {extraLearnerListOpen ? (
                          <div
                            role="listbox"
                            aria-label="Add another learner"
                            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                          >
                            {extraLearnerCandidates.length === 0 ? (
                              <p className="px-2.5 py-2 text-xs text-slate-500">
                                No other learners found.
                              </p>
                            ) : (
                              extraLearnerCandidates.map((candidate) => (
                                <button
                                  key={candidate.id}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleAddExtraLearner(candidate);
                                  }}
                                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100"
                                >
                                  <span className="truncate">
                                    {candidate.fullName}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                    {candidate.englishLevel}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {visibleRoster.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-center text-xs text-slate-500">
                        No learners in this roster yet. Use &ldquo;Add another
                        learner...&rdquo; above if needed.
                      </p>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {visibleRoster.map((row) => (
                          <div
                            key={row.learnerId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-xs font-semibold text-slate-800">
                                {row.learnerName}
                              </span>
                              {row.learnerLevel &&
                              row.learnerLevel !== cefrLevel ? (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                  {row.learnerLevel}
                                </span>
                              ) : null}
                            </div>

                            <div className="flex items-center gap-1">
                              {ATTENDANCE_STATUSES.map((st) => {
                                const active = row.status === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      handleSetLearnerStatus(row.learnerId, st)
                                    }
                                    className={cn(
                                      "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                                      active && st === "present"
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : active && st === "absent"
                                          ? "border-rose-600 bg-rose-600 text-white"
                                          : active && st === "excused"
                                            ? "border-amber-500 bg-amber-500 text-white"
                                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                    )}
                                  >
                                    {ATTENDANCE_STATUS_LABELS[st]}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                aria-label={`Remove ${row.learnerName} from session`}
                                title="Not in this class group"
                                onClick={() =>
                                  handleRemoveFromRoster(row.learnerId)
                                }
                                className="ml-1 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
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
              {isPending ? "Saving..." : "Save Attendance"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
