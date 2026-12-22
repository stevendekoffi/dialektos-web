import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CefrLevel } from "@/lib/domain/cefr";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import type {
  AttendanceListResult,
  AttendanceRepository,
  LiveSessionAttendance,
  LiveSessionAttendanceEntry,
  SaveAttendanceInput,
} from "@/lib/data/types";
import type {
  AttendanceFilters,
  AttendanceSortField,
  AttendanceStatus,
} from "@/lib/validation/attendance";

const SORT_COLUMN_MAP: Record<AttendanceSortField, string> = {
  session_date: "session_date",
  cefr_level: "cefr_level",
  class_label: "class_label",
  teacher: "teacher_name_snapshot",
};

type RawEntryRow =
  Database["public"]["Tables"]["live_session_attendance_entries"]["Row"] & {
    learners?: { full_name: string } | { full_name: string }[] | null;
  };

type RawSessionRow =
  Database["public"]["Tables"]["live_session_attendances"]["Row"] & {
    teachers?: { full_name: string } | { full_name: string }[] | null;
    live_session_attendance_entries?: RawEntryRow[] | null;
  };

function mapAttendanceRow(row: RawSessionRow): LiveSessionAttendance {
  const teacherJoin = Array.isArray(row.teachers)
    ? row.teachers[0]
    : row.teachers;

  const entries: LiveSessionAttendanceEntry[] = (
    row.live_session_attendance_entries ?? []
  )
    .map((e) => {
      const learnerJoin = Array.isArray(e.learners)
        ? e.learners[0]
        : e.learners;
      return {
        id: e.id,
        learnerId: e.learner_id,
        learnerName:
          learnerJoin?.full_name || e.learner_name_snapshot || "Learner",
        status: e.status as AttendanceStatus,
      };
    })
    .sort((a, b) => a.learnerName.localeCompare(b.learnerName));

  let presentCount = 0;
  let absentCount = 0;
  let excusedCount = 0;
  for (const e of entries) {
    if (e.status === "present") presentCount += 1;
    else if (e.status === "absent") absentCount += 1;
    else excusedCount += 1;
  }

  return {
    id: row.id,
    sessionDate: row.session_date.slice(0, 10),
    cefrLevel: row.cefr_level as CefrLevel,
    classId: row.class_id ?? null,
    classLabel: row.class_label ?? "",
    topic: row.topic ?? "",
    teacherId: row.teacher_id,
    teacherName:
      teacherJoin?.full_name || row.teacher_name_snapshot || "Unassigned",
    presentCount,
    absentCount,
    excusedCount,
    entries,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SESSION_SELECT = `
  *,
  teachers(full_name),
  live_session_attendance_entries(
    id,
    session_id,
    learner_id,
    learner_name_snapshot,
    status,
    created_at,
    learners(full_name)
  )
`;

export function createSupabaseAttendanceRepository(
  supabase: SupabaseClient<Database>
): AttendanceRepository {
  async function resolveSnapshots(input: {
    teacherId?: string | null;
    learnerIds: string[];
  }) {
    let teacherName = "Unassigned";
    if (input.teacherId) {
      const { data: teacherRow } = await supabase
        .from("teachers")
        .select("full_name")
        .eq("id", input.teacherId)
        .maybeSingle();
      if (teacherRow?.full_name) teacherName = teacherRow.full_name;
    }

    const learnerNameById = new Map<string, string>();
    if (input.learnerIds.length > 0) {
      const { data: learnerRows } = await supabase
        .from("learners")
        .select("id, full_name")
        .in("id", input.learnerIds);
      for (const l of learnerRows ?? []) {
        learnerNameById.set(l.id, l.full_name);
      }
    }

    return { teacherName, learnerNameById };
  }

  return {
    async list(filters: AttendanceFilters): Promise<AttendanceListResult> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "session_date";
      const ascending = filters.sortDir === "asc";

      let query = supabase
        .from("live_session_attendances")
        .select(SESSION_SELECT)
        .gte("session_date", filters.from)
        .lte("session_date", filters.to);

      if (filters.level) {
        query = query.eq("cefr_level", filters.level);
      }
      if (filters.teacherId) {
        query = query.eq("teacher_id", filters.teacherId);
      }

      query = query.order(sortColumn, { ascending, nullsFirst: false });
      if (sortColumn !== "session_date") {
        query = query.order("session_date", { ascending: false });
      }
      query = query.order("created_at", { ascending: false });

      const { data, error } = await query.range(0, 2000);
      if (error) {
        throw new Error(
          `Failed to load attendance sheets: ${error.message}`
        );
      }

      let mapped = ((data ?? []) as RawSessionRow[]).map(mapAttendanceRow);
      if (filters.q) {
        const q = filters.q.toLowerCase();
        mapped = mapped.filter(
          (s) =>
            s.classLabel.toLowerCase().includes(q) ||
            s.topic.toLowerCase().includes(q) ||
            s.teacherName.toLowerCase().includes(q) ||
            s.entries.some((e) => e.learnerName.toLowerCase().includes(q))
        );
      }

      const total = mapped.length;
      let totalPresentMarks = 0;
      let totalAbsentMarks = 0;
      let totalExcusedMarks = 0;
      for (const s of mapped) {
        totalPresentMarks += s.presentCount;
        totalAbsentMarks += s.absentCount;
        totalExcusedMarks += s.excusedCount;
      }

      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(filters.page, totalPages);
      const fromIdx = (safePage - 1) * filters.size;
      mapped = mapped.slice(fromIdx, fromIdx + filters.size);

      return {
        items: mapped,
        total,
        page: safePage,
        size: filters.size,
        totalPages,
        totalSessions: total,
        totalPresentMarks,
        totalAbsentMarks,
        totalExcusedMarks,
      };
    },

    async listAvailablePeriods(): Promise<{ years: string[]; months: string[] }> {
      const { data, error } = await supabase
        .from("live_session_attendances")
        .select("session_date")
        .order("session_date", { ascending: false })
        .range(0, 9999);

      if (error) {
        throw new Error(`Failed to load attendance periods: ${error.message}`);
      }

      const todayIso = getTodayIsoInParis();
      const years = new Set<string>([todayIso.slice(0, 4)]);
      const months = new Set<string>([todayIso.slice(0, 7)]);
      for (const row of data ?? []) {
        if (row.session_date) {
          years.add(row.session_date.slice(0, 4));
          months.add(row.session_date.slice(0, 7));
        }
      }
      return {
        years: Array.from(years).sort((a, b) => b.localeCompare(a)),
        months: Array.from(months).sort((a, b) => b.localeCompare(a)),
      };
    },

    async get(id: string): Promise<LiveSessionAttendance | null> {
      const { data, error } = await supabase
        .from("live_session_attendances")
        .select(SESSION_SELECT)
        .eq("id", id)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch attendance sheet: ${error.message}`);
      }
      if (!data) return null;
      return mapAttendanceRow(data as RawSessionRow);
    },

    async create(input: SaveAttendanceInput): Promise<LiveSessionAttendance> {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const learnerIds = Array.from(
        new Set(input.entries.map((e) => e.learnerId))
      );
      const { teacherName, learnerNameById } = await resolveSnapshots({
        teacherId: input.teacherId,
        learnerIds,
      });

      const { data: createdSession, error: sessionErr } = await supabase
        .from("live_session_attendances")
        .insert({
          session_date: input.sessionDate.slice(0, 10),
          cefr_level: input.cefrLevel,
          class_id: input.classId || null,
          class_label: (input.classLabel ?? "").trim(),
          topic: (input.topic ?? "").trim(),
          teacher_id: input.teacherId || null,
          teacher_name_snapshot: teacherName,
          created_by: user?.id ?? null,
        })
        .select("id")
        .single();

      if (sessionErr || !createdSession) {
        throw new Error(
          sessionErr?.message || "Failed to save attendance sheet."
        );
      }

      const dedupEntries = Array.from(
        new Map(input.entries.map((e) => [e.learnerId, e])).values()
      );
      const entryRows = dedupEntries.map((e) => ({
        session_id: createdSession.id,
        learner_id: e.learnerId,
        learner_name_snapshot: learnerNameById.get(e.learnerId) ?? "Learner",
        status: e.status,
      }));

      const { error: entriesErr } = await supabase
        .from("live_session_attendance_entries")
        .insert(entryRows);

      if (entriesErr) {
        await supabase
          .from("live_session_attendances")
          .delete()
          .eq("id", createdSession.id);
        throw new Error(
          `Failed to save attendee statuses: ${entriesErr.message}`
        );
      }

      const full = await this.get(createdSession.id);
      if (!full) {
        throw new Error("Attendance sheet saved but could not be reloaded.");
      }
      return full;
    },

    async update(
      id: string,
      input: SaveAttendanceInput
    ): Promise<LiveSessionAttendance> {
      const learnerIds = Array.from(
        new Set(input.entries.map((e) => e.learnerId))
      );
      const { teacherName, learnerNameById } = await resolveSnapshots({
        teacherId: input.teacherId,
        learnerIds,
      });

      const { error: updateErr } = await supabase
        .from("live_session_attendances")
        .update({
          session_date: input.sessionDate.slice(0, 10),
          cefr_level: input.cefrLevel,
          class_id: input.classId || null,
          class_label: (input.classLabel ?? "").trim(),
          topic: (input.topic ?? "").trim(),
          teacher_id: input.teacherId || null,
          teacher_name_snapshot: teacherName,
        })
        .eq("id", id);

      if (updateErr) {
        throw new Error(
          `Failed to update attendance sheet: ${updateErr.message}`
        );
      }

      const { error: delErr } = await supabase
        .from("live_session_attendance_entries")
        .delete()
        .eq("session_id", id);

      if (delErr) {
        throw new Error(
          `Failed to replace attendee entries: ${delErr.message}`
        );
      }

      const dedupEntries = Array.from(
        new Map(input.entries.map((e) => [e.learnerId, e])).values()
      );
      const entryRows = dedupEntries.map((e) => ({
        session_id: id,
        learner_id: e.learnerId,
        learner_name_snapshot: learnerNameById.get(e.learnerId) ?? "Learner",
        status: e.status,
      }));

      const { error: insErr } = await supabase
        .from("live_session_attendance_entries")
        .insert(entryRows);

      if (insErr) {
        throw new Error(`Failed to save attendee entries: ${insErr.message}`);
      }

      const full = await this.get(id);
      if (!full) {
        throw new Error("Attendance sheet updated but could not be reloaded.");
      }
      return full;
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase
        .from("live_session_attendances")
        .delete()
        .eq("id", id);
      if (error) {
        throw new Error(error.message);
      }
    },
  };
}
