import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CefrLevel } from "@/lib/domain/cefr";
import {
  computeActionTotalScore,
  roundScore,
  type ActionTaskType,
  type CallSubtype,
} from "@/lib/domain/operations";
import { buildLearnerProgressReport } from "@/lib/domain/progress-report";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import type { LearnerStatus } from "@/lib/domain/status";
import { sanitizePostgrestOrTerm } from "@/lib/data/supabase/mappers";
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
import type {
  OperationFilters,
  OperationSortField,
} from "@/lib/validation/operations";
import type { ProgressReportFilters } from "@/lib/validation/progress-report";
import type { AttendanceStatus } from "@/lib/validation/attendance";
import type { TeacherStatus } from "@/lib/validation/teacher";

const SORT_COLUMN_MAP: Record<OperationSortField, string> = {
  action_date: "action_date",
  task_type: "task_type",
  teacher: "teacher_name_snapshot",
  participant: "participant_label",
  cefr_level: "cefr_level",
  score: "total_score",
};

type RawActionRow = Database["public"]["Tables"]["action_reports"]["Row"] & {
  teachers?: { full_name: string } | { full_name: string }[] | null;
  learners?: { full_name: string } | { full_name: string }[] | null;
};

function mapActionRow(row: RawActionRow): ActionReport {
  const teacherJoin = Array.isArray(row.teachers) ? row.teachers[0] : row.teachers;
  const learnerJoin = Array.isArray(row.learners) ? row.learners[0] : row.learners;

  return {
    id: row.id,
    actionDate: row.action_date.slice(0, 10),
    taskType: row.task_type as ActionTaskType,
    callSubtype: (row.call_subtype ?? null) as CallSubtype | null,
    teacherId: row.teacher_id,
    teacherName:
      teacherJoin?.full_name || row.teacher_name_snapshot || "Unassigned",
    learnerId: row.learner_id,
    participantLabel: learnerJoin?.full_name || row.participant_label,
    cefrLevel: (row.cefr_level ?? null) as CefrLevel | null,
    topicComment: row.topic_comment ?? "",
    grammarScore:
      row.grammar_score !== null ? Number(row.grammar_score) : null,
    lexicalScore:
      row.lexical_score !== null ? Number(row.lexical_score) : null,
    pronunciationScore:
      row.pronunciation_score !== null ? Number(row.pronunciation_score) : null,
    fluencyScore:
      row.fluency_score !== null ? Number(row.fluency_score) : null,
    dictationScore:
      row.dictation_score !== null ? Number(row.dictation_score) : null,
    readingPronunciationScore:
      row.reading_pronunciation_score !== null
        ? Number(row.reading_pronunciation_score)
        : null,
    totalScore: row.total_score !== null ? Number(row.total_score) : null,
    maxScore: row.max_score !== null ? Number(row.max_score) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function applyOperationFilters<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends { gte: any; lte: any; eq: any; or: any },
>(
  query: T,
  filters: Omit<OperationFilters, "page" | "size" | "sortField" | "sortDir">
): T {
  let q = query
    .gte("action_date", filters.from)
    .lte("action_date", filters.to);

  if (filters.teacherId) {
    q = q.eq("teacher_id", filters.teacherId);
  }
  if (filters.learnerId) {
    q = q.eq("learner_id", filters.learnerId);
  }
  if (filters.taskType) {
    q = q.eq("task_type", filters.taskType);
  }
  if (filters.callSubtype) {
    q = q.eq("call_subtype", filters.callSubtype);
  }
  if (filters.level) {
    q = q.eq("cefr_level", filters.level);
  }
  if (filters.q) {
    const safeTerm = sanitizePostgrestOrTerm(filters.q);
    if (safeTerm) {
      q = q.or(
        `participant_label.ilike.%${safeTerm}%,teacher_name_snapshot.ilike.%${safeTerm}%,topic_comment.ilike.%${safeTerm}%`
      );
    }
  }
  return q;
}

export function createSupabaseOperationsRepository(
  supabase: SupabaseClient<Database>
): OperationsRepository {
  async function resolveSnapshots(input: {
    teacherId?: string | null;
    learnerId?: string | null;
    participantLabel: string;
    cefrLevel?: CefrLevel | null;
  }) {
    let teacherName = "";
    let participantLabel = input.participantLabel.trim();
    let cefrLevel = input.cefrLevel ?? null;

    if (input.teacherId) {
      const { data: t } = await supabase
        .from("teachers")
        .select("full_name")
        .eq("id", input.teacherId)
        .maybeSingle();
      if (t?.full_name) teacherName = t.full_name;
    }

    if (input.learnerId) {
      const { data: l } = await supabase
        .from("learners")
        .select("full_name, english_level")
        .eq("id", input.learnerId)
        .maybeSingle();
      if (l) {
        if (!participantLabel) participantLabel = l.full_name;
        if (!cefrLevel) cefrLevel = l.english_level as CefrLevel;
      }
    }

    if (!participantLabel) {
      participantLabel = cefrLevel ? `${cefrLevel} Class` : "Group Session";
    }

    return { teacherName, participantLabel, cefrLevel };
  }

  return {
    async list(
      filters: OperationFilters
    ): Promise<PaginatedResult<ActionReport>> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "action_date";
      const ascending = filters.sortDir === "asc";

      let query = supabase
        .from("action_reports")
        .select("*, teachers(full_name), learners(full_name)", {
          count: "exact",
        });

      query = applyOperationFilters(query, filters);
      query = query.order(sortColumn, {
        ascending,
        nullsFirst: false,
      });
      if (sortColumn !== "action_date") {
        query = query.order("action_date", { ascending: false });
      }
      query = query.order("created_at", { ascending: false });

      const from = (Math.max(1, filters.page) - 1) * filters.size;
      const to = from + filters.size - 1;
      const { data, count, error } = await query.range(from, to);

      if (error) {
        throw new Error(`Failed to list action reports: ${error.message}`);
      }

      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);

      return {
        items: ((data ?? []) as RawActionRow[]).map(mapActionRow),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
      };
    },

    async getSummary(filters: OperationFilters): Promise<OperationsSummary> {
      let query = supabase
        .from("action_reports")
        .select(
          "task_type, total_score, max_score, teacher_id, teacher_name_snapshot, learner_id, participant_label"
        );
      query = applyOperationFilters(query, filters);
      const { data, error } = await query.range(0, 9999);

      if (error) {
        throw new Error(`Failed to summarize action reports: ${error.message}`);
      }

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

      for (const row of data ?? []) {
        teachers.add(row.teacher_id || row.teacher_name_snapshot);
        participants.add(row.learner_id || row.participant_label);

        switch (row.task_type) {
          case "call":
            callCount += 1;
            if (row.total_score !== null && row.max_score) {
              callPctSum +=
                (Number(row.total_score) / Number(row.max_score)) * 100;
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
            if (row.total_score !== null) {
              unitTestSum += Number(row.total_score);
              gradedUnitTestCount += 1;
            }
            break;
        }
      }

      return {
        totalActions: (data ?? []).length,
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
      const { data, error } = await supabase
        .from("action_reports")
        .select("action_date");

      if (error) {
        throw new Error(`Failed to list action periods: ${error.message}`);
      }

      const today = getTodayIsoInParis();
      const years = new Set<string>([today.slice(0, 4)]);
      const months = new Set<string>([today.slice(0, 7)]);

      for (const row of data ?? []) {
        if (row.action_date) {
          years.add(row.action_date.slice(0, 4));
          months.add(row.action_date.slice(0, 7));
        }
      }

      return {
        years: Array.from(years).sort((a, b) => b.localeCompare(a)),
        months: Array.from(months).sort((a, b) => b.localeCompare(a)),
      };
    },

    async listOptions(): Promise<OperationsOptions> {
      const [teachersRes, learnersRes] = await Promise.all([
        supabase
          .from("teachers")
          .select("id, full_name, status")
          .order("full_name", { ascending: true }),
        supabase
          .from("learners")
          .select("id, full_name, english_level, status")
          .order("full_name", { ascending: true }),
      ]);

      if (teachersRes.error) {
        throw new Error(`Failed to load teachers: ${teachersRes.error.message}`);
      }
      if (learnersRes.error) {
        throw new Error(`Failed to load learners: ${learnersRes.error.message}`);
      }

      return {
        teachers: (teachersRes.data ?? []).map((t) => ({
          id: t.id,
          fullName: t.full_name,
          status: t.status as TeacherStatus,
        })),
        learners: (learnersRes.data ?? []).map((l) => ({
          id: l.id,
          fullName: l.full_name,
          englishLevel: l.english_level as CefrLevel,
          status: l.status as LearnerStatus,
        })),
      };
    },

    async create(input: CreateActionReportInput): Promise<ActionReport> {
      const { teacherName, participantLabel, cefrLevel } =
        await resolveSnapshots({
          teacherId: input.teacherId,
          learnerId: input.learnerId,
          participantLabel: input.participantLabel,
          cefrLevel: input.cefrLevel,
        });

      const isCall = input.taskType === "call";
      const callSubtype = isCall ? (input.callSubtype ?? "conversation") : null;
      const isDictation = isCall && callSubtype === "dictation";
      const isConversation = isCall && !isDictation;
      const isTest = input.taskType === "unit_test";

      const { totalScore, maxScore } = computeActionTotalScore({
        taskType: input.taskType,
        callSubtype,
        level: cefrLevel,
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

      const { data, error } = await supabase
        .from("action_reports")
        .insert({
          action_date: input.actionDate.slice(0, 10),
          task_type: input.taskType,
          call_subtype: callSubtype,
          teacher_id: input.teacherId || null,
          teacher_name_snapshot: teacherName,
          learner_id: input.learnerId || null,
          participant_label: participantLabel,
          cefr_level: cefrLevel,
          topic_comment: (input.topicComment ?? "").trim(),
          grammar_score: isConversation ? (input.grammarScore ?? null) : null,
          lexical_score: isConversation ? (input.lexicalScore ?? null) : null,
          pronunciation_score: isConversation
            ? (input.pronunciationScore ?? null)
            : null,
          fluency_score: isConversation ? (input.fluencyScore ?? null) : null,
          dictation_score: isDictation ? (input.dictationScore ?? null) : null,
          reading_pronunciation_score: isDictation
            ? (input.readingPronunciationScore ?? null)
            : null,
          total_score: totalScore,
          max_score: maxScore,
        })
        .select("*, teachers(full_name), learners(full_name)")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to log action report.");
      }

      return mapActionRow(data as RawActionRow);
    },

    async update(
      id: string,
      input: UpdateActionReportInput
    ): Promise<ActionReport> {
      const { data: existing, error: getErr } = await supabase
        .from("action_reports")
        .select("*")
        .eq("id", id)
        .single();

      if (getErr || !existing) {
        throw new Error(getErr?.message || "Action report not found.");
      }

      const nextTask = (input.taskType ?? existing.task_type) as ActionTaskType;
      const nextTeacherId =
        input.teacherId !== undefined ? input.teacherId : existing.teacher_id;
      const nextLearnerId =
        input.learnerId !== undefined ? input.learnerId : existing.learner_id;
      const requestedLabel =
        input.participantLabel ?? existing.participant_label;
      const requestedLevel =
        input.cefrLevel !== undefined
          ? input.cefrLevel
          : (existing.cefr_level as CefrLevel | null);

      const { teacherName, participantLabel, cefrLevel } =
        await resolveSnapshots({
          teacherId: nextTeacherId,
          learnerId: nextLearnerId,
          participantLabel: requestedLabel,
          cefrLevel: requestedLevel,
        });

      const isCall = nextTask === "call";
      const nextCallSubtype = isCall
        ? ((input.callSubtype !== undefined
            ? input.callSubtype
            : existing.call_subtype) ?? "conversation")
        : null;
      const isDictation = isCall && nextCallSubtype === "dictation";
      const isConversation = isCall && !isDictation;
      const isTest = nextTask === "unit_test";

      const grammarScore = isConversation
        ? input.grammarScore !== undefined
          ? input.grammarScore
          : existing.grammar_score !== null
            ? Number(existing.grammar_score)
            : null
        : null;
      const lexicalScore = isConversation
        ? input.lexicalScore !== undefined
          ? input.lexicalScore
          : existing.lexical_score !== null
            ? Number(existing.lexical_score)
            : null
        : null;
      const pronunciationScore = isConversation
        ? input.pronunciationScore !== undefined
          ? input.pronunciationScore
          : existing.pronunciation_score !== null
            ? Number(existing.pronunciation_score)
            : null
        : null;
      const fluencyScore = isConversation
        ? input.fluencyScore !== undefined
          ? input.fluencyScore
          : existing.fluency_score !== null
            ? Number(existing.fluency_score)
            : null
        : null;
      const dictationScore = isDictation
        ? input.dictationScore !== undefined
          ? input.dictationScore
          : existing.dictation_score !== null
            ? Number(existing.dictation_score)
            : null
        : null;
      const readingPronunciationScore = isDictation
        ? input.readingPronunciationScore !== undefined
          ? input.readingPronunciationScore
          : existing.reading_pronunciation_score !== null
            ? Number(existing.reading_pronunciation_score)
            : null
        : null;
      const unitTestScore = isTest
        ? input.unitTestScore !== undefined
          ? input.unitTestScore
          : existing.total_score !== null
            ? Number(existing.total_score)
            : null
        : null;

      const { totalScore, maxScore } = computeActionTotalScore({
        taskType: nextTask,
        callSubtype: nextCallSubtype,
        level: cefrLevel,
        grammarScore,
        lexicalScore,
        pronunciationScore,
        fluencyScore,
        dictationScore,
        readingPronunciationScore,
        unitTestScore,
      });

      const { data, error } = await supabase
        .from("action_reports")
        .update({
          action_date: (input.actionDate ?? existing.action_date).slice(0, 10),
          task_type: nextTask,
          call_subtype: nextCallSubtype,
          teacher_id: nextTeacherId || null,
          teacher_name_snapshot: teacherName,
          learner_id: nextLearnerId || null,
          participant_label: participantLabel,
          cefr_level: cefrLevel,
          topic_comment:
            input.topicComment !== undefined
              ? input.topicComment.trim()
              : existing.topic_comment,
          grammar_score: grammarScore,
          lexical_score: lexicalScore,
          pronunciation_score: pronunciationScore,
          fluency_score: fluencyScore,
          dictation_score: dictationScore,
          reading_pronunciation_score: readingPronunciationScore,
          total_score: totalScore,
          max_score: maxScore,
        })
        .eq("id", id)
        .select("*, teachers(full_name), learners(full_name)")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to update action report.");
      }

      return mapActionRow(data as RawActionRow);
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase
        .from("action_reports")
        .delete()
        .eq("id", id);

      if (error) {
        throw new Error(error.message);
      }
    },

    async exportRows(
      filters: Omit<OperationFilters, "page" | "size">
    ): Promise<ActionReport[]> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "action_date";
      const ascending = filters.sortDir === "asc";

      let query = supabase
        .from("action_reports")
        .select("*, teachers(full_name), learners(full_name)");
      query = applyOperationFilters(query, filters);
      query = query.order(sortColumn, {
        ascending,
        nullsFirst: false,
      });
      if (sortColumn !== "action_date") {
        query = query.order("action_date", { ascending: false });
      }
      query = query.order("created_at", { ascending: false });

      const { data, error } = await query.range(0, 9999);
      if (error) {
        throw new Error(`Failed to export action reports: ${error.message}`);
      }

      return ((data ?? []) as RawActionRow[]).map(mapActionRow);
    },

    async getLearnerProgressReport(
      learnerId: string,
      filters: ProgressReportFilters
    ): Promise<LearnerProgressReport | null> {
      const minDate =
        filters.from < filters.thirtyDaysFrom
          ? filters.from
          : filters.thirtyDaysFrom;
      const maxDate =
        filters.to > filters.thirtyDaysTo ? filters.to : filters.thirtyDaysTo;

      const [learnerRes, learnerActionsRes, cohortRes, attendanceRes] =
        await Promise.all([
          supabase
            .from("learners")
            .select("id, full_name, english_level")
            .eq("id", learnerId)
            .maybeSingle(),
          supabase
            .from("action_reports")
            .select("*, teachers(full_name), learners(full_name)")
            .eq("learner_id", learnerId)
            .gte("action_date", minDate)
            .lte("action_date", maxDate)
            .order("action_date", { ascending: false })
            .range(0, 9999),
          supabase
            .from("action_reports")
            .select("cefr_level, total_score, max_score")
            .eq("task_type", "call")
            .or("call_subtype.eq.conversation,call_subtype.is.null")
            .not("total_score", "is", null)
            .gte("action_date", filters.from)
            .lte("action_date", filters.to)
            .range(0, 9999),
          supabase
            .from("live_session_attendance_entries")
            .select(
              "status, live_session_attendances!inner(session_date)"
            )
            .eq("learner_id", learnerId)
            .gte("live_session_attendances.session_date", filters.from)
            .lte("live_session_attendances.session_date", filters.to)
            .range(0, 9999),
        ]);

      if (learnerRes.error) {
        throw new Error(
          `Failed to load learner for report: ${learnerRes.error.message}`
        );
      }
      if (!learnerRes.data) {
        return null;
      }
      if (learnerActionsRes.error) {
        throw new Error(
          `Failed to load learner actions: ${learnerActionsRes.error.message}`
        );
      }
      if (cohortRes.error) {
        throw new Error(
          `Failed to load CEFR benchmark calls: ${cohortRes.error.message}`
        );
      }
      if (attendanceRes.error) {
        throw new Error(
          `Failed to load learner attendance: ${attendanceRes.error.message}`
        );
      }

      const learnerActions = (
        (learnerActionsRes.data ?? []) as RawActionRow[]
      ).map(mapActionRow);

      const cohortConversationCalls = (cohortRes.data ?? []).map((row) => ({
        cefrLevel: (row.cefr_level ?? null) as CefrLevel | null,
        totalScore:
          row.total_score !== null ? Number(row.total_score) : null,
        maxScore: row.max_score !== null ? Number(row.max_score) : null,
      }));

      const learnerAttendanceStatuses = (attendanceRes.data ?? []).map(
        (row) => row.status as AttendanceStatus
      );

      return buildLearnerProgressReport({
        learner: {
          id: learnerRes.data.id,
          fullName: learnerRes.data.full_name,
          englishLevel: learnerRes.data.english_level as CefrLevel,
        },
        learnerActions,
        cohortConversationCalls,
        learnerAttendanceStatuses,
        filters,
      });
    },
  };
}
