"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Search, X } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import {
  createActionReportAction,
  updateActionReportAction,
} from "@/app/(staff)/operations/actions";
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
import type { ActionReport, OperationsOptions } from "@/lib/data/types";
import { CEFR_LEVELS, formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";
import {
  ACTION_TASK_LABELS,
  ACTION_TASK_TYPES,
  CALL_GRADING_CRITERIA,
  CALL_SUBTYPES,
  CALL_SUBTYPE_LABELS,
  DICTATION_GRADING_CRITERIA,
  computeActionTotalScore,
  formatScoreValue,
  getCallScaleForLevel,
  type ActionTaskType,
  type CallSubtype,
} from "@/lib/domain/operations";
import { cn } from "@/lib/utils";
import {
  actionReportFormSchema,
  type ActionReportFormValues,
} from "@/lib/validation/operations";

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface ActionReportFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report?: ActionReport | null;
  options: OperationsOptions;
}

export function ActionReportFormDrawer({
  open,
  onOpenChange,
  report,
  options,
}: ActionReportFormDrawerProps) {
  const isEditing = Boolean(report);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [ownerQuery, setOwnerQuery] = React.useState("");
  const [ownerListOpen, setOwnerListOpen] = React.useState(false);
  const [learnerQuery, setLearnerQuery] = React.useState("");
  const [learnerListOpen, setLearnerListOpen] = React.useState(false);

  const drawerKey = open ? (report?.id ?? "new") : "closed";
  const [prevDrawerKey, setPrevDrawerKey] = React.useState("closed");
  if (drawerKey !== prevDrawerKey) {
    setPrevDrawerKey(drawerKey);
    if (open) {
      setServerError(null);
      setOwnerListOpen(false);
      setLearnerListOpen(false);

      const initialTeacher = report?.teacherId
        ? options.teachers.find((t) => t.id === report.teacherId)
        : null;
      setOwnerQuery(
        initialTeacher?.fullName ??
          (report?.teacherId ? report.teacherName : "")
      );

      const initialLearner = report?.learnerId
        ? options.learners.find((l) => l.id === report.learnerId)
        : null;
      setLearnerQuery(
        initialLearner?.fullName ??
          (report?.learnerId ? report.participantLabel : "")
      );
    }
  }

  const getInitialValues = React.useCallback((): z.input<
    typeof actionReportFormSchema
  > => {
    const matchedLearner = report?.learnerId
      ? options.learners.find((l) => l.id === report.learnerId)
      : null;
    const learnerDisplayName = matchedLearner?.fullName ?? "";
    const initialGroupLabel =
      report?.learnerId &&
      report.participantLabel.trim() === learnerDisplayName.trim()
        ? ""
        : (report?.participantLabel ?? "");

    return {
      actionDate: report?.actionDate ?? "",
      taskType:
        report?.taskType ?? ("" as unknown as ActionTaskType),
      callSubtype:
        report?.taskType === "call"
          ? (report.callSubtype ?? "conversation")
          : (report?.callSubtype ?? null),
      teacherId: report?.teacherId ?? "",
      learnerId: report?.learnerId ?? "",
      participantLabel: initialGroupLabel,
      cefrLevel: report?.cefrLevel ?? null,
      topicComment: report?.topicComment ?? "",
      grammarScore: report?.grammarScore ?? null,
      lexicalScore: report?.lexicalScore ?? null,
      pronunciationScore: report?.pronunciationScore ?? null,
      fluencyScore: report?.fluencyScore ?? null,
      dictationScore: report?.dictationScore ?? null,
      readingPronunciationScore: report?.readingPronunciationScore ?? null,
      unitTestScore:
        report?.taskType === "unit_test" ? report.totalScore : null,
    };
  }, [report, options.learners]);

  const defaultValues = React.useMemo(
    () => getInitialValues(),
    [getInitialValues]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<
    z.input<typeof actionReportFormSchema>,
    unknown,
    ActionReportFormValues
  >({
    resolver: zodResolver(actionReportFormSchema),
    defaultValues,
  });

  React.useEffect(() => {
    if (open) {
      reset(getInitialValues());
    }
  }, [open, getInitialValues, reset]);

  const [
    taskType,
    callSubtype,
    teacherId,
    learnerId,
    cefrLevel,
    grammarScore,
    lexicalScore,
    pronunciationScore,
    fluencyScore,
    dictationScore,
    readingPronunciationScore,
    unitTestScore,
  ] = useWatch({
    control,
    name: [
      "taskType",
      "callSubtype",
      "teacherId",
      "learnerId",
      "cefrLevel",
      "grammarScore",
      "lexicalScore",
      "pronunciationScore",
      "fluencyScore",
      "dictationScore",
      "readingPronunciationScore",
      "unitTestScore",
    ],
  });

  const activeTask = (taskType || null) as ActionTaskType | null;
  const activeLevel = (cefrLevel || null) as CefrLevel | null;
  const isLevelA = activeLevel === "A1" || activeLevel === "A2";
  const showCallTypeSelector = activeTask === "call" && isLevelA;
  const activeSubtype = (
    activeTask === "call" && activeLevel && !isLevelA
      ? "conversation"
      : callSubtype || null
  ) as CallSubtype | null;
  const isDictation =
    activeTask === "call" && isLevelA && activeSubtype === "dictation";
  const canShowCallGrading =
    activeTask === "call" &&
    Boolean(activeLevel) &&
    (!isLevelA || Boolean(activeSubtype));
  const { maxTotal, maxPerCriterion } = getCallScaleForLevel(activeLevel);
  const effectiveMaxTotal = isDictation ? 10 : maxTotal;

  const liveTotal = computeActionTotalScore({
    taskType: activeTask ?? "call",
    callSubtype: activeSubtype,
    level: activeLevel,
    grammarScore:
      grammarScore === "" || grammarScore === undefined || grammarScore === null
        ? null
        : Number(grammarScore),
    lexicalScore:
      lexicalScore === "" || lexicalScore === undefined || lexicalScore === null
        ? null
        : Number(lexicalScore),
    pronunciationScore:
      pronunciationScore === "" ||
      pronunciationScore === undefined ||
      pronunciationScore === null
        ? null
        : Number(pronunciationScore),
    fluencyScore:
      fluencyScore === "" || fluencyScore === undefined || fluencyScore === null
        ? null
        : Number(fluencyScore),
    dictationScore:
      dictationScore === "" ||
      dictationScore === undefined ||
      dictationScore === null
        ? null
        : Number(dictationScore),
    readingPronunciationScore:
      readingPronunciationScore === "" ||
      readingPronunciationScore === undefined ||
      readingPronunciationScore === null
        ? null
        : Number(readingPronunciationScore),
    unitTestScore:
      unitTestScore === "" ||
      unitTestScore === undefined ||
      unitTestScore === null
        ? null
        : Number(unitTestScore),
  });

  const matchingTeachers = React.useMemo(() => {
    const q = normalizeSearch(ownerQuery);
    const list = !q
      ? options.teachers
      : options.teachers.filter((t) =>
          normalizeSearch(t.fullName).includes(q)
        );
    return list.slice(0, 25);
  }, [options.teachers, ownerQuery]);

  const matchingLearners = React.useMemo(() => {
    const q = normalizeSearch(learnerQuery);
    const list = !q
      ? options.learners
      : options.learners.filter((l) =>
          normalizeSearch(l.fullName).includes(q)
        );
    return list.slice(0, 25);
  }, [options.learners, learnerQuery]);

  const syncCallSubtypeForLevel = (
    nextTask: ActionTaskType | null,
    nextLevel: CefrLevel | null
  ) => {
    if (nextTask !== "call") {
      setValue("callSubtype", null);
      return;
    }
    if (nextLevel && nextLevel !== "A1" && nextLevel !== "A2") {
      setValue("callSubtype", "conversation", { shouldValidate: true });
    } else if (nextLevel === "A1" || nextLevel === "A2") {
      if (activeLevel !== "A1" && activeLevel !== "A2") {
        setValue("callSubtype", null);
      }
    } else {
      setValue("callSubtype", null);
    }
  };

  const handleTaskTypeChange = (nextTask: ActionTaskType) => {
    setValue("taskType", nextTask, { shouldValidate: true });
    if (nextTask !== "call") {
      setValue("callSubtype", null);
      return;
    }
    if (activeLevel && !isLevelA) {
      setValue("callSubtype", "conversation", { shouldValidate: true });
    } else if (!isEditing) {
      setValue("callSubtype", null);
    }
  };

  const handlePickOwner = (teacher: OperationsOptions["teachers"][number]) => {
    setValue("teacherId", teacher.id, { shouldValidate: true });
    setOwnerQuery(teacher.fullName);
    setOwnerListOpen(false);
  };

  const handleClearOwner = () => {
    setValue("teacherId", "", { shouldValidate: true });
    setOwnerQuery("");
    setOwnerListOpen(false);
  };

  const handlePickLearner = (learner: OperationsOptions["learners"][number]) => {
    setValue("learnerId", learner.id, { shouldValidate: true });
    setValue("cefrLevel", learner.englishLevel, { shouldValidate: true });
    syncCallSubtypeForLevel(activeTask, learner.englishLevel);
    setLearnerQuery(learner.fullName);
    setLearnerListOpen(false);
  };

  const handleClearLearner = () => {
    setValue("learnerId", "", { shouldValidate: true });
    if (!isEditing) {
      setValue("cefrLevel", null);
      syncCallSubtypeForLevel(activeTask, null);
    }
    setLearnerQuery("");
    setLearnerListOpen(false);
  };

  const onSubmit = async (values: ActionReportFormValues) => {
    setServerError(null);
    const res =
      isEditing && report
        ? await updateActionReportAction(report.id, values)
        : await createActionReportAction(values);

    if (!res.ok) {
      setServerError(res.error);
      return;
    }

    toast.success(
      isEditing
        ? `Updated ${ACTION_TASK_LABELS[res.data.taskType]} for ${res.data.participantLabel}`
        : `Logged ${ACTION_TASK_LABELS[res.data.taskType]} for ${res.data.participantLabel}`
    );
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="sm:max-w-lg">
        <DrawerHeader>
          <DrawerTitle>
            {isEditing ? "Edit action report" : "Log action"}
          </DrawerTitle>
          <DrawerDescription>
            Record calls, live sessions, workouts, week-end activities, or unit
            tests across any owner and learner.
          </DrawerDescription>
        </DrawerHeader>

        <form
          id="action-report-form"
          onSubmit={handleSubmit(onSubmit)}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="action-date"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Action date <span className="text-rose-500">*</span>
                </label>
                <Controller
                  control={control}
                  name="actionDate"
                  render={({ field }) => (
                    <AppDateInput
                      id="action-date"
                      value={field.value}
                      onChange={field.onChange}
                      aria-invalid={errors.actionDate ? "true" : undefined}
                    />
                  )}
                />
                {errors.actionDate ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.actionDate.message}
                  </p>
                ) : null}
              </div>

              <div className="relative">
                <label
                  htmlFor="action-owner-search"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Owner
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="action-owner-search"
                    type="text"
                    autoComplete="off"
                    value={ownerQuery}
                    placeholder="Type teacher name..."
                    className="pl-8 pr-8"
                    onFocus={() => setOwnerListOpen(true)}
                    onBlur={() => setOwnerListOpen(false)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOwnerQuery(val);
                      setOwnerListOpen(true);
                      if (teacherId) {
                        setValue("teacherId", "", { shouldValidate: true });
                      }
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
                      onClick={handleClearOwner}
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
                    className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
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
                              handlePickOwner(teacher);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                              isPicked
                                ? "bg-brand/10 font-semibold text-brand"
                                : "text-slate-700 hover:bg-slate-100"
                            )}
                          >
                            <span className="truncate">{teacher.fullName}</span>
                            {isPicked ? (
                              <Check
                                className="h-3.5 w-3.5 shrink-0 text-brand"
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

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Action / Task type <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ACTION_TASK_TYPES.map((task) => {
                  const selected = activeTask === task;
                  return (
                    <button
                      key={task}
                      type="button"
                      onClick={() => handleTaskTypeChange(task)}
                      className={cn(
                        "h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                        selected
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {ACTION_TASK_LABELS[task]}
                    </button>
                  );
                })}
              </div>
              {errors.taskType ? (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.taskType.message}
                </p>
              ) : null}
            </div>

            {showCallTypeSelector ? (
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-700">
                  Call type <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {CALL_SUBTYPES.map((sub) => {
                    const selected = callSubtype === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() =>
                          setValue("callSubtype", sub as CallSubtype, {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "h-9 rounded-lg border text-xs font-medium transition-colors",
                          selected
                            ? "border-brand bg-brand text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {CALL_SUBTYPE_LABELS[sub]}
                      </button>
                    );
                  })}
                </div>
                {errors.callSubtype ? (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.callSubtype.message}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="relative">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="action-learner-search"
                    className="text-xs font-medium text-slate-700"
                  >
                    Learner
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Not restricted to owner&apos;s classes
                  </span>
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="action-learner-search"
                    type="text"
                    autoComplete="off"
                    value={learnerQuery}
                    placeholder="Type learner name to search..."
                    className="pl-8 pr-8"
                    onFocus={() => setLearnerListOpen(true)}
                    onBlur={() => setLearnerListOpen(false)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLearnerQuery(val);
                      setLearnerListOpen(true);
                      if (learnerId) {
                        setValue("learnerId", "", { shouldValidate: true });
                      }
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
                      onClick={handleClearLearner}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {learnerListOpen ? (
                  <div
                    role="listbox"
                    aria-label="Matching learners"
                    className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                  >
                    {matchingLearners.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-slate-500">
                        No matching learner found.
                      </p>
                    ) : (
                      matchingLearners.map((learner) => {
                        const isPicked = learner.id === learnerId;
                        return (
                          <button
                            key={learner.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickLearner(learner);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                              isPicked
                                ? "bg-brand/10 font-semibold text-brand"
                                : "text-slate-700 hover:bg-slate-100"
                            )}
                          >
                            <span className="truncate">{learner.fullName}</span>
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="action-participant-label"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Class / Group label{" "}
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <Input
                    id="action-participant-label"
                    placeholder="e.g. A2C, B1+ Group"
                    {...register("participantLabel")}
                  />
                  {errors.participantLabel ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {errors.participantLabel.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="action-level"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    CEFR Level{" "}
                    {activeTask === "call" ? (
                      <span className="text-rose-500">*</span>
                    ) : null}
                  </label>
                  <Controller
                    control={control}
                    name="cefrLevel"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? ""}
                        onValueChange={(val) => {
                          const nextLvl =
                            val === "none" ? null : (val as CefrLevel);
                          field.onChange(nextLvl);
                          syncCallSubtypeForLevel(activeTask, nextLvl);
                        }}
                      >
                        <SelectTrigger id="action-level">
                          <SelectValue placeholder="Select CEFR level" />
                        </SelectTrigger>
                        <SelectContent>
                          {activeTask !== "call" ? (
                            <SelectItem value="none">Not specified</SelectItem>
                          ) : null}
                          {CEFR_LEVELS.map((lvl) => (
                            <SelectItem key={lvl} value={lvl}>
                              {formatCefrLabel(lvl)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.cefrLevel ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {errors.cefrLevel.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="action-topic-comment"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Topic / Comment
              </label>
              <Input
                id="action-topic-comment"
                placeholder="e.g. Body Language, Reported Speech, Unit 4 Assessment..."
                {...register("topicComment")}
              />
            </div>

            {canShowCallGrading ? (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {isDictation
                        ? "Dictation Evaluation Criteria"
                        : "Call Evaluation Criteria"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isDictation
                        ? "Total score should be a maximum of 10 (Dictation + Reading & Pronunciation)."
                        : activeLevel === "A1" || activeLevel === "A2"
                          ? `${activeLevel} scale: max 2.5 per criterion (Total / 10)`
                          : `${activeLevel} scale: max 5 per criterion (Total / 20)`}
                    </p>
                  </div>
                  <div className="rounded-lg border border-brand/20 bg-white px-3 py-1.5 text-right">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Total Score
                    </p>
                    <p className="font-mono text-sm font-bold text-brand">
                      {liveTotal.totalScore !== null
                        ? `${formatScoreValue(liveTotal.totalScore)} / ${effectiveMaxTotal}`
                        : `— / ${effectiveMaxTotal}`}
                    </p>
                  </div>
                </div>

                {isDictation ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {DICTATION_GRADING_CRITERIA.map((criterion) => {
                      const fieldError = errors[criterion.key];
                      return (
                        <div key={criterion.key}>
                          <label
                            htmlFor={`action-${criterion.key}`}
                            className="mb-1 block text-xs font-medium text-slate-700"
                          >
                            {criterion.label}
                          </label>
                          <Input
                            id={`action-${criterion.key}`}
                            type="number"
                            min={0}
                            max={10}
                            step={0.5}
                            placeholder={
                              criterion.key === "dictationScore"
                                ? "e.g. 8"
                                : "e.g. 2"
                            }
                            {...register(criterion.key)}
                          />
                          {fieldError ? (
                            <p className="mt-1 text-xs text-rose-600">
                              {fieldError.message}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CALL_GRADING_CRITERIA.map((criterion) => {
                      const fieldError = errors[criterion.key];
                      return (
                        <div key={criterion.key}>
                          <label
                            htmlFor={`action-${criterion.key}`}
                            className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700"
                          >
                            <span>{criterion.label}</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              /{maxPerCriterion}
                            </span>
                          </label>
                          <Input
                            id={`action-${criterion.key}`}
                            type="number"
                            min={0}
                            max={maxPerCriterion}
                            step={0.5}
                            placeholder={`0 – ${maxPerCriterion}`}
                            {...register(criterion.key)}
                          />
                          {fieldError ? (
                            <p className="mt-1 text-xs text-rose-600">
                              {fieldError.message}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {activeTask === "unit_test" ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex-1">
                    <label
                      htmlFor="action-unit-test-score"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Unit Test Score (out of 50)
                    </label>
                    <Input
                      id="action-unit-test-score"
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      placeholder="0 – 50"
                      {...register("unitTestScore")}
                    />
                    {errors.unitTestScore ? (
                      <p className="mt-1 text-xs text-rose-600">
                        {errors.unitTestScore.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="rounded-lg border border-brand/20 bg-white px-3.5 py-2 text-right">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Result
                    </p>
                    <p className="font-mono text-sm font-bold text-brand">
                      {liveTotal.totalScore !== null
                        ? `${formatScoreValue(liveTotal.totalScore)} / 50`
                        : "— / 50"}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </DrawerBody>

          <DrawerFooter>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? isEditing
                  ? "Saving..."
                  : "Logging..."
                : isEditing
                  ? "Save changes"
                  : "Save action"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
