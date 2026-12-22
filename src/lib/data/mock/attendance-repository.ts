import { CEFR_ORDER } from "@/lib/domain/cefr";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";
import type {
  AttendanceListResult,
  AttendanceRepository,
  LiveSessionAttendance,
  LiveSessionAttendanceEntry,
  SaveAttendanceInput,
} from "@/lib/data/types";
import type { AttendanceFilters } from "@/lib/validation/attendance";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

function countStatuses(entries: LiveSessionAttendanceEntry[]) {
  let presentCount = 0;
  let absentCount = 0;
  let excusedCount = 0;
  for (const e of entries) {
    if (e.status === "present") presentCount += 1;
    else if (e.status === "absent") absentCount += 1;
    else excusedCount += 1;
  }
  return { presentCount, absentCount, excusedCount };
}

export function createMockAttendanceRepository(
  customStore?: MockStore
): AttendanceRepository {
  const store = customStore ?? getSharedMockStore();

  function buildSession(
    id: string,
    input: SaveAttendanceInput,
    createdAt: string,
    updatedAt: string
  ): LiveSessionAttendance {
    const teacher = input.teacherId
      ? (store.teachers.find((t) => t.id === input.teacherId) ?? null)
      : null;

    const entries: LiveSessionAttendanceEntry[] = input.entries.map(
      (entry, idx) => {
        const learner = store.learners.find((l) => l.id === entry.learnerId);
        return {
          id: `${id}-entry-${idx + 1}`,
          learnerId: entry.learnerId,
          learnerName: learner?.fullName ?? "Learner",
          status: entry.status,
        };
      }
    );

    const counts = countStatuses(entries);

    return {
      id,
      sessionDate: input.sessionDate.slice(0, 10),
      cefrLevel: input.cefrLevel,
      classId: input.classId ?? null,
      classLabel: (input.classLabel ?? "").trim(),
      topic: (input.topic ?? "").trim(),
      teacherId: teacher?.id ?? input.teacherId ?? null,
      teacherName:
        teacher?.fullName ?? (input.teacherId ? "Dialektos Teacher" : "Unassigned"),
      ...counts,
      entries,
      createdAt,
      updatedAt,
    };
  }

  return {
    async list(filters: AttendanceFilters): Promise<AttendanceListResult> {
      const matching = store.attendanceSessions.filter((s) => {
        if (s.sessionDate < filters.from || s.sessionDate > filters.to) {
          return false;
        }
        if (filters.level && s.cefrLevel !== filters.level) return false;
        if (filters.teacherId && s.teacherId !== filters.teacherId) return false;
        if (filters.q) {
          const q = filters.q.toLowerCase();
          const hit =
            s.classLabel.toLowerCase().includes(q) ||
            s.topic.toLowerCase().includes(q) ||
            s.teacherName.toLowerCase().includes(q) ||
            s.entries.some((e) => e.learnerName.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      });

      const factor = filters.sortDir === "asc" ? 1 : -1;
      const collator = new Intl.Collator("en", {
        numeric: true,
        sensitivity: "base",
      });
      const sorted = [...matching].sort((a, b) => {
        let cmp = 0;
        switch (filters.sortField) {
          case "session_date":
            cmp = a.sessionDate.localeCompare(b.sessionDate);
            break;
          case "cefr_level":
            cmp = CEFR_ORDER[a.cefrLevel] - CEFR_ORDER[b.cefrLevel];
            break;
          case "class_label":
            cmp = collator.compare(a.classLabel, b.classLabel);
            break;
          case "teacher":
            cmp = collator.compare(a.teacherName, b.teacherName);
            break;
        }
        if (cmp === 0) cmp = b.createdAt.localeCompare(a.createdAt);
        return cmp * factor;
      });

      let totalPresentMarks = 0;
      let totalAbsentMarks = 0;
      let totalExcusedMarks = 0;
      for (const s of sorted) {
        totalPresentMarks += s.presentCount;
        totalAbsentMarks += s.absentCount;
        totalExcusedMarks += s.excusedCount;
      }

      const total = sorted.length;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(filters.page, totalPages);
      const start = (safePage - 1) * filters.size;

      return {
        items: sorted.slice(start, start + filters.size),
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
      const todayIso = getTodayIsoInParis();
      const years = new Set<string>([todayIso.slice(0, 4)]);
      const months = new Set<string>([todayIso.slice(0, 7)]);
      for (const s of store.attendanceSessions) {
        years.add(s.sessionDate.slice(0, 4));
        months.add(s.sessionDate.slice(0, 7));
      }
      return {
        years: Array.from(years).sort((a, b) => b.localeCompare(a)),
        months: Array.from(months).sort((a, b) => b.localeCompare(a)),
      };
    },

    async get(id: string): Promise<LiveSessionAttendance | null> {
      return store.attendanceSessions.find((s) => s.id === id) ?? null;
    },

    async create(input: SaveAttendanceInput): Promise<LiveSessionAttendance> {
      const now = new Date().toISOString();
      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const record = buildSession(id, input, now, now);
      store.attendanceSessions.unshift(record);
      return record;
    },

    async update(
      id: string,
      input: SaveAttendanceInput
    ): Promise<LiveSessionAttendance> {
      const idx = store.attendanceSessions.findIndex((s) => s.id === id);
      if (idx === -1) throw new Error("Attendance sheet not found.");
      const existing = store.attendanceSessions[idx];
      const updated = buildSession(
        id,
        input,
        existing.createdAt,
        new Date().toISOString()
      );
      store.attendanceSessions[idx] = updated;
      return updated;
    },

    async remove(id: string): Promise<void> {
      const idx = store.attendanceSessions.findIndex((s) => s.id === id);
      if (idx === -1) throw new Error("Attendance sheet not found.");
      store.attendanceSessions.splice(idx, 1);
    },
  };
}
