import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { isUuid } from "@/lib/data/supabase/mappers";
import type { CefrLevel } from "@/lib/domain/cefr";
import {
  deriveTimePeriodFromTime,
  normalizeSessionTimeTo24h,
  type ClassTimePeriod,
} from "@/lib/domain/classes";
import type { LearnerStatus } from "@/lib/domain/status";
import type {
  ClassRepository,
  ClassScheduleSlot,
  SaveClassInput,
  SchoolClass,
} from "@/lib/data/types";

type RawScheduleRow = Database["public"]["Tables"]["class_schedules"]["Row"] & {
  teachers?: { full_name: string } | { full_name: string }[] | null;
};

type RawClassRow = Database["public"]["Tables"]["classes"]["Row"] & {
  class_schedules?: RawScheduleRow[] | null;
  individual_learner?: { full_name: string } | { full_name: string }[] | null;
};

type RawEnrolledLearnerRow = {
  id: string;
  full_name: string;
  english_level: string;
  status: string;
  class_id: string | null;
};

const CLASS_SELECT = `
  *,
  individual_learner:learners!classes_individual_learner_id_fkey(full_name),
  class_schedules(
    id,
    class_id,
    day_of_week,
    teacher_id,
    time_period,
    session_time,
    created_at,
    teachers(full_name)
  )
`;

function mapClassRow(
  row: RawClassRow,
  learners: RawEnrolledLearnerRow[]
): SchoolClass {
  const indJoin = Array.isArray(row.individual_learner)
    ? row.individual_learner[0]
    : row.individual_learner;

  const schedules: ClassScheduleSlot[] = (row.class_schedules ?? [])
    .map((s) => {
      const teacherJoin = Array.isArray(s.teachers)
        ? s.teachers[0]
        : s.teachers;
      const slotTime =
        normalizeSessionTimeTo24h(s.session_time || row.session_time) ||
        s.session_time ||
        row.session_time ||
        "";
      const slotPeriod =
        deriveTimePeriodFromTime(slotTime) ??
        (s.time_period as ClassTimePeriod | null) ??
        (row.time_period as ClassTimePeriod | null) ??
        null;
      return {
        id: s.id,
        dayOfWeek: Number(s.day_of_week),
        teacherId: s.teacher_id,
        teacherName: teacherJoin?.full_name ?? "Unassigned",
        timePeriod: slotPeriod,
        sessionTime: slotTime,
      };
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  const enrolledLearners = learners
    .filter((l) =>
      row.is_individual
        ? l.id === row.individual_learner_id || l.class_id === row.id
        : l.class_id === row.id
    )
    .map((l) => ({
      id: l.id,
      fullName: l.full_name,
      englishLevel: l.english_level as CefrLevel,
      status: l.status as LearnerStatus,
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return {
    id: row.id,
    name: row.name,
    isIndividual: Boolean(row.is_individual),
    individualLearnerId: row.individual_learner_id,
    individualLearnerName: indJoin?.full_name ?? null,
    cefrLevel: (row.cefr_level ?? null) as CefrLevel | null,
    sessionsPerWeek: Number(row.sessions_per_week),
    timePeriod: (row.time_period ?? null) as ClassTimePeriod | null,
    sessionTime: row.session_time ?? "",
    isActive: Boolean(row.is_active),
    schedules,
    enrolledLearners,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createSupabaseClassRepository(
  supabase: SupabaseClient<Database>
): ClassRepository {
  return {
    async list(filters?: { activeOnly?: boolean }): Promise<SchoolClass[]> {
      let query = supabase
        .from("classes")
        .select(CLASS_SELECT)
        .order("name", { ascending: true });

      if (filters?.activeOnly) {
        query = query.eq("is_active", true);
      }

      const [classesRes, learnersRes] = await Promise.all([
        query,
        supabase
          .from("learners")
          .select("id, full_name, english_level, status, class_id")
          .order("full_name", { ascending: true })
          .range(0, 5000),
      ]);

      if (classesRes.error) {
        throw new Error(`Failed to fetch classes: ${classesRes.error.message}`);
      }
      if (learnersRes.error) {
        throw new Error(
          `Failed to fetch class members: ${learnersRes.error.message}`
        );
      }

      const learners = (learnersRes.data ?? []) as RawEnrolledLearnerRow[];
      return ((classesRes.data ?? []) as unknown as RawClassRow[]).map((row) =>
        mapClassRow(row, learners)
      );
    },

    async get(id: string): Promise<SchoolClass | null> {
      if (!isUuid(id)) return null;
      const [classRes, learnersRes] = await Promise.all([
        supabase.from("classes").select(CLASS_SELECT).eq("id", id).maybeSingle(),
        supabase
          .from("learners")
          .select("id, full_name, english_level, status, class_id")
          .order("full_name", { ascending: true })
          .range(0, 5000),
      ]);

      if (classRes.error) {
        throw new Error(`Failed to fetch class: ${classRes.error.message}`);
      }
      if (!classRes.data) return null;

      const learners = (learnersRes.data ?? []) as RawEnrolledLearnerRow[];
      return mapClassRow(classRes.data as unknown as RawClassRow, learners);
    },

    async create(input: SaveClassInput): Promise<SchoolClass> {
      const dedupSchedules = Array.from(
        new Map(input.schedules.map((s) => [s.dayOfWeek, s])).values()
      ).map((s) => {
        const slotTime =
          normalizeSessionTimeTo24h(s.sessionTime ?? input.sessionTime) ||
          (s.sessionTime ?? input.sessionTime ?? "").trim();
        const slotPeriod =
          deriveTimePeriodFromTime(slotTime) ??
          s.timePeriod ??
          input.timePeriod ??
          null;
        return {
          day_of_week: s.dayOfWeek,
          teacher_id: s.teacherId || null,
          session_time: slotTime,
          time_period: slotPeriod,
        };
      });

      const firstWithTime = dedupSchedules.find((s) => s.session_time);
      const classTime =
        firstWithTime?.session_time ||
        normalizeSessionTimeTo24h(input.sessionTime) ||
        (input.sessionTime ?? "").trim();
      const classPeriod =
        deriveTimePeriodFromTime(classTime) ??
        firstWithTime?.time_period ??
        input.timePeriod ??
        null;

      const { data: created, error: createErr } = await supabase
        .from("classes")
        .insert({
          name: input.name.trim(),
          is_individual: Boolean(input.isIndividual),
          individual_learner_id:
            input.isIndividual && input.individualLearnerId
              ? input.individualLearnerId
              : null,
          cefr_level: input.cefrLevel ?? null,
          sessions_per_week: input.sessionsPerWeek,
          time_period: classPeriod,
          session_time: classTime,
          is_active: input.isActive ?? true,
        })
        .select("id")
        .single();

      if (createErr || !created) {
        if (createErr?.code === "23505") {
          throw new Error(
            `A class named "${input.name.trim()}" already exists.`
          );
        }
        throw new Error(createErr?.message || "Failed to create class.");
      }

      if (dedupSchedules.length > 0) {
        const { error: schErr } = await supabase.from("class_schedules").insert(
          dedupSchedules.map((s) => ({
            class_id: created.id,
            day_of_week: s.day_of_week,
            teacher_id: s.teacher_id,
            session_time: s.session_time,
            time_period: s.time_period,
          }))
        );
        if (schErr) {
          await supabase.from("classes").delete().eq("id", created.id);
          throw new Error(`Failed to save class schedule: ${schErr.message}`);
        }
      }

      const full = await this.get(created.id);
      if (!full) throw new Error("Class created but could not be reloaded.");
      return full;
    },

    async update(id: string, input: SaveClassInput): Promise<SchoolClass> {
      const dedupSchedules = Array.from(
        new Map(input.schedules.map((s) => [s.dayOfWeek, s])).values()
      ).map((s) => {
        const slotTime =
          normalizeSessionTimeTo24h(s.sessionTime ?? input.sessionTime) ||
          (s.sessionTime ?? input.sessionTime ?? "").trim();
        const slotPeriod =
          deriveTimePeriodFromTime(slotTime) ??
          s.timePeriod ??
          input.timePeriod ??
          null;
        return {
          day_of_week: s.dayOfWeek,
          teacher_id: s.teacherId || null,
          session_time: slotTime,
          time_period: slotPeriod,
        };
      });

      const firstWithTime = dedupSchedules.find((s) => s.session_time);
      const classTime =
        firstWithTime?.session_time ||
        normalizeSessionTimeTo24h(input.sessionTime) ||
        (input.sessionTime ?? "").trim();
      const classPeriod =
        deriveTimePeriodFromTime(classTime) ??
        firstWithTime?.time_period ??
        input.timePeriod ??
        null;

      const { error: upErr } = await supabase
        .from("classes")
        .update({
          name: input.name.trim(),
          is_individual: Boolean(input.isIndividual),
          individual_learner_id:
            input.isIndividual && input.individualLearnerId
              ? input.individualLearnerId
              : null,
          cefr_level: input.cefrLevel ?? null,
          sessions_per_week: input.sessionsPerWeek,
          time_period: classPeriod,
          session_time: classTime,
          is_active: input.isActive ?? true,
        })
        .eq("id", id);

      if (upErr) {
        if (upErr.code === "23505") {
          throw new Error(
            `A class named "${input.name.trim()}" already exists.`
          );
        }
        throw new Error(upErr.message);
      }

      const { error: delErr } = await supabase
        .from("class_schedules")
        .delete()
        .eq("class_id", id);
      if (delErr) {
        throw new Error(`Failed to update class schedule: ${delErr.message}`);
      }

      if (dedupSchedules.length > 0) {
        const { error: insErr } = await supabase.from("class_schedules").insert(
          dedupSchedules.map((s) => ({
            class_id: id,
            day_of_week: s.day_of_week,
            teacher_id: s.teacher_id,
            session_time: s.session_time,
            time_period: s.time_period,
          }))
        );
        if (insErr) {
          throw new Error(`Failed to save class schedule: ${insErr.message}`);
        }
      }

      const full = await this.get(id);
      if (!full) throw new Error("Class updated but could not be reloaded.");
      return full;
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from("classes").delete().eq("id", id);
      if (error) {
        throw new Error(error.message);
      }
    },
  };
}
