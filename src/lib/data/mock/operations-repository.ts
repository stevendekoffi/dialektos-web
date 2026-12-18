import { CEFR_ORDER } from "@/lib/domain/cefr";
import { computeActionTotalScore, roundScore } from "@/lib/domain/operations";
import { buildLearnerProgressReport } from "@/lib/domain/progress-report";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import type {
  ActionReport,
  CreateActionReportInput,
  LearnerProgressReport,
  OperationsOptions,
  OperationsRepository,
  OperationsSummary,
  PaginatedResult,
  UpdateActionReportInput,
} from "@/lib/data/types";
import type { OperationFilters } from "@/lib/validation/operations";
import type { ProgressReportFilters } from "@/lib/validation/progress-report";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

function matchesOperationFilters(
  item: ActionReport,
  filters: Omit<OperationFilters, "page" | "size" | "sortField" | "sortDir">
): boolean {
  if (item.actionDate < filters.from || item.actionDate > filters.to) {
    return false;
  }
  if (filters.teacherId && item.teacherId !== filters.teacherId) {
    return false;
  }
  if (filters.learnerId && item.learnerId !== filters.learnerId) {
    return false;
  }
  if (filters.taskType && item.taskType !== filters.taskType) {
    return false;
  }
  if (filters.callSubtype && item.callSubtype !== filters.callSubtype) {
    return false;
  }
  if (filters.level && item.cefrLevel !== filters.level) {
    return false;
  }
  if (filters.q) {
    const q = filters.q.toLowerCase();
    const hit =
      item.participantLabel.toLowerCase().includes(q) ||
      item.teacherName.toLowerCase().includes(q) ||
      item.topicComment.toLowerCase().includes(q);
    if (!hit) return false;
  }
  return true;
}

function sortOperationItems(
  items: ActionReport[],
  sortField: OperationFilters["sortField"],
  sortDir: OperationFilters["sortDir"]
): ActionReport[] {
  const factor = sortDir === "asc" ? 1 : -1;
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

  return [...items].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "action_date":
        cmp = a.actionDate.localeCompare(b.actionDate);
        break;
      case "task_type":
        cmp = collator.compare(a.taskType, b.taskType);
        break;
      case "teacher":
        cmp = collator.compare(a.teacherName, b.teacherName);
        break;
      case "participant":
        cmp = collator.compare(a.participantLabel, b.participantLabel);
        break;
      case "cefr_level":
        cmp =
          (a.cefrLevel ? CEFR_ORDER[a.cefrLevel] : 99) -
          (b.cefrLevel ? CEFR_ORDER[b.cefrLevel] : 99);
        break;
      case "score": {
        const pctA =
          a.totalScore !== null && a.maxScore
            ? a.totalScore / a.maxScore
            : -1;
        const pctB =
          b.totalScore !== null && b.maxScore
            ? b.totalScore / b.maxScore
            : -1;
        cmp = pctA - pctB;
        break;
      }
    }
    if (cmp === 0) {
      cmp = b.createdAt.localeCompare(a.createdAt);
    }
    return cmp * factor;
  });
}

export function createMockOperationsRepository(
  customStore?: MockStore
): OperationsRepository {
  const store = customStore ?? getSharedMockStore();

  function buildRecord(
    id: string,
    input: CreateActionReportInput,
    createdAt: string,
    updatedAt: string
  ): ActionReport {
    const teacher = input.teacherId
      ? (store.teachers.find((t) => t.id === input.teacherId) ?? null)
      : null;
    const learner = input.learnerId
      ? (store.learners.find((l) => l.id === input.learnerId) ?? null)
      : null;
    const level = input.cefrLevel ?? learner?.englishLevel ?? null;
    const participantLabel =
      (input.participantLabel ?? "").trim() ||
      learner?.fullName ||
      (level ? `${level} Class` : "Group Session");

    const isCall = input.taskType === "call";
    const callSubtype = isCall ? (input.callSubtype ?? "conversation") : null;
    const isDictation = isCall && callSubtype === "dictation";
    const isConversation = isCall && !isDictation;
    const isTest = input.taskType === "unit_test";

    const { totalScore, maxScore } = computeActionTotalScore({
      taskType: input.taskType,
      callSubtype,
      level,
      grammarScore: isConversation ? (input.grammarScore ?? null) : null,
      lexicalScore: isConversation ? (input.lexicalScore ?? null) : null,
      pronunciationScore: isConversation ? (input.pronunciationScore ?? null) : null,
      fluencyScore: isConversation ? (input.fluencyScore ?? null) : null,
      dictationScore: isDictation ? (input.dictationScore ?? null) : null,
      readingPronunciationScore: isDictation
        ? (input.readingPronunciationScore ?? null)
        : null,
      unitTestScore: isTest ? (input.unitTestScore ?? null) : null,
    });

    return {
      id,
      actionDate: input.actionDate.slice(0, 10),
      taskType: input.taskType,
      callSubtype,
      teacherId: teacher?.id ?? input.teacherId ?? null,
      teacherName:
        teacher?.fullName ?? (input.teacherId ? "Dialektos Teacher" : "Unassigned"),
      learnerId: learner?.id ?? input.learnerId ?? null,
      participantLabel,
      cefrLevel: level,
      topicComment: (input.topicComment ?? "").trim(),
      grammarScore: isConversation ? (input.grammarScore ?? null) : null,
      lexicalScore: isConversation ? (input.lexicalScore ?? null) : null,
      pronunciationScore: isConversation ? (input.pronunciationScore ?? null) : null,
      fluencyScore: isConversation ? (input.fluencyScore ?? null) : null,
      dictationScore: isDictation ? (input.dictationScore ?? null) : null,
      readingPronunciationScore: isDictation
        ? (input.readingPronunciationScore ?? null)
        : null,
      totalScore,
      maxScore,
      createdAt,
      updatedAt,
    };
  }

  return {
    async list(filters: OperationFilters): Promise<PaginatedResult<ActionReport>> {
      const filtered = store.actionReports.filter((item) =>
        matchesOperationFilters(item, filters)
      );
      const sorted = sortOperationItems(
        filtered,
        filters.sortField,
        filters.sortDir
      );
      const total = sorted.length;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);
      const start = (safePage - 1) * filters.size;
      return {
        items: sorted.slice(start, start + filters.size),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
      };
    },

    async getSummary(filters: OperationFilters): Promise<OperationsSummary> {
      const matching = store.actionReports.filter((item) =>
        matchesOperationFilters(item, filters)
      );

      let callCount = 0;
      let liveSessionCount = 0;
      let workoutCount = 0;
      let weekendActivityCount = 0;
      let unitTestCount = 0;
      let callPctSum = 0;
      let gradedCallCount = 0;
      let unitTestSum = 0;
      let gradedUnitTestCount = 0;
      const teachers = new Set<string>();
      const participants = new Set<string>();

      for (const item of matching) {
        if (item.teacherName) teachers.add(item.teacherName);
        if (item.participantLabel) participants.add(item.participantLabel);

        switch (item.taskType) {
          case "call":
            callCount += 1;
            if (item.totalScore !== null && item.maxScore) {
              callPctSum += (item.totalScore / item.maxScore) * 100;
              gradedCallCount += 1;
            }
            break;
          case "live_session":
            liveSessionCount += 1;
            break;
          case "workout":
            workoutCount += 1;
            break;
          case "weekend_activity":
            weekendActivityCount += 1;
            break;
          case "unit_test":
            unitTestCount += 1;
            if (item.totalScore !== null) {
              unitTestSum += item.totalScore;
              gradedUnitTestCount += 1;
            }
            break;
        }
      }

      return {
        totalActions: matching.length,
        callCount,
        liveSessionCount,
        workoutCount,
        weekendActivityCount,
        unitTestCount,
        avgCallPct:
          gradedCallCount > 0 ? roundScore(callPctSum / gradedCallCount) : null,
        avgUnitTestScore:
          gradedUnitTestCount > 0
            ? roundScore(unitTestSum / gradedUnitTestCount)
            : null,
        uniqueTeachersCount: teachers.size,
        uniqueParticipantsCount: participants.size,
      };
    },

    async listAvailablePeriods(): Promise<{ years: string[]; months: string[] }> {
      const today = getTodayIsoInParis();
      const years = new Set<string>([today.slice(0, 4)]);
      const months = new Set<string>([today.slice(0, 7)]);

      for (const item of store.actionReports) {
        years.add(item.actionDate.slice(0, 4));
        months.add(item.actionDate.slice(0, 7));
      }

      return {
        years: Array.from(years).sort((a, b) => b.localeCompare(a)),
        months: Array.from(months).sort((a, b) => b.localeCompare(a)),
      };
    },

    async listOptions(): Promise<OperationsOptions> {
      return {
        teachers: store.teachers
          .map((t) => ({
            id: t.id,
            fullName: t.fullName,
            status: t.status,
          }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
        learners: store.learners
          .map((l) => ({
            id: l.id,
            fullName: l.fullName,
            englishLevel: l.englishLevel,
            status: l.status,
          }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      };
    },

    async create(input: CreateActionReportInput): Promise<ActionReport> {
      const nowIso = new Date().toISOString();
      const record = buildRecord(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        input,
        nowIso,
        nowIso
      );
      store.actionReports.unshift(record);
      return record;
    },

    async update(
      id: string,
      input: UpdateActionReportInput
    ): Promise<ActionReport> {
      const idx = store.actionReports.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error("Action report not found.");
      const existing = store.actionReports[idx];
      const merged: CreateActionReportInput = {
        actionDate: input.actionDate ?? existing.actionDate,
        taskType: input.taskType ?? existing.taskType,
        callSubtype:
          input.callSubtype !== undefined
            ? input.callSubtype
            : existing.callSubtype,
        teacherId:
          input.teacherId !== undefined ? input.teacherId : existing.teacherId,
        learnerId:
          input.learnerId !== undefined ? input.learnerId : existing.learnerId,
        participantLabel: input.participantLabel ?? existing.participantLabel,
        cefrLevel:
          input.cefrLevel !== undefined ? input.cefrLevel : existing.cefrLevel,
        topicComment: input.topicComment ?? existing.topicComment,
        grammarScore:
          input.grammarScore !== undefined
            ? input.grammarScore
            : existing.grammarScore,
        lexicalScore:
          input.lexicalScore !== undefined
            ? input.lexicalScore
            : existing.lexicalScore,
        pronunciationScore:
          input.pronunciationScore !== undefined
            ? input.pronunciationScore
            : existing.pronunciationScore,
        fluencyScore:
          input.fluencyScore !== undefined
            ? input.fluencyScore
            : existing.fluencyScore,
        dictationScore:
          input.dictationScore !== undefined
            ? input.dictationScore
            : existing.dictationScore,
        readingPronunciationScore:
          input.readingPronunciationScore !== undefined
            ? input.readingPronunciationScore
            : existing.readingPronunciationScore,
        unitTestScore:
          input.unitTestScore !== undefined
            ? input.unitTestScore
            : existing.taskType === "unit_test"
              ? existing.totalScore
              : null,
      };
      const updated = buildRecord(
        id,
        merged,
        existing.createdAt,
        new Date().toISOString()
      );
      store.actionReports[idx] = updated;
      return updated;
    },

    async remove(id: string): Promise<void> {
      const idx = store.actionReports.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error("Action report not found.");
      store.actionReports.splice(idx, 1);
    },

    async exportRows(
      filters: Omit<OperationFilters, "page" | "size">
    ): Promise<ActionReport[]> {
      const filtered = store.actionReports.filter((item) =>
        matchesOperationFilters(item, filters)
      );
      return sortOperationItems(filtered, filters.sortField, filters.sortDir);
    },

    async getLearnerProgressReport(
      learnerId: string,
      filters: ProgressReportFilters
    ): Promise<LearnerProgressReport | null> {
      const learner = store.learners.find((l) => l.id === learnerId);
      if (!learner) return null;

      const minDate =
        filters.from < filters.thirtyDaysFrom
          ? filters.from
          : filters.thirtyDaysFrom;
      const maxDate =
        filters.to > filters.thirtyDaysTo ? filters.to : filters.thirtyDaysTo;

      const learnerActions = store.actionReports.filter(
        (a) =>
          a.learnerId === learnerId &&
          a.actionDate >= minDate &&
          a.actionDate <= maxDate
      );

      const cohortConversationCalls = store.actionReports
        .filter(
          (a) =>
            a.taskType === "call" &&
            a.callSubtype !== "dictation" &&
            a.totalScore !== null &&
            a.actionDate >= filters.from &&
            a.actionDate <= filters.to
        )
        .map((a) => ({
          cefrLevel: a.cefrLevel,
          totalScore: a.totalScore,
          maxScore: a.maxScore,
        }));

      const learnerAttendanceStatuses = store.attendanceSessions
        .filter(
          (s) => s.sessionDate >= filters.from && s.sessionDate <= filters.to
        )
        .flatMap((s) =>
          s.entries
            .filter((e) => e.learnerId === learnerId)
            .map((e) => e.status)
        );

      return buildLearnerProgressReport({
        learner: {
          id: learner.id,
          fullName: learner.fullName,
          englishLevel: learner.englishLevel,
        },
        learnerActions,
        cohortConversationCalls,
        learnerAttendanceStatuses,
        filters,
      });
    },
  };
}
