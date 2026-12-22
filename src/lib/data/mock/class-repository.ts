import {
  deriveTimePeriodFromTime,
  normalizeSessionTimeTo24h,
} from "@/lib/domain/classes";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";
import type {
  ClassRepository,
  ClassScheduleSlot,
  SaveClassInput,
  SchoolClass,
} from "@/lib/data/types";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

export function createMockClassRepository(
  customStore?: MockStore
): ClassRepository {
  const store = customStore ?? getSharedMockStore();

  function hydrateClass(raw: SchoolClass): SchoolClass {
    const individualLearner = raw.individualLearnerId
      ? (store.learners.find((l) => l.id === raw.individualLearnerId) ?? null)
      : null;

    const schedules: ClassScheduleSlot[] = [...raw.schedules]
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
      .map((s) => {
        const teacher = s.teacherId
          ? (store.teachers.find((t) => t.id === s.teacherId) ?? null)
          : null;
        const resolvedTime =
          normalizeSessionTimeTo24h(s.sessionTime || raw.sessionTime) ||
          s.sessionTime ||
          raw.sessionTime ||
          "";
        const resolvedPeriod =
          deriveTimePeriodFromTime(resolvedTime) ??
          s.timePeriod ??
          raw.timePeriod ??
          null;
        return {
          ...s,
          teacherName: teacher?.fullName ?? "Unassigned",
          sessionTime: resolvedTime,
          timePeriod: resolvedPeriod,
        };
      });

    const enrolledLearners = store.learners
      .filter((l) =>
        raw.isIndividual
          ? l.id === raw.individualLearnerId || l.classId === raw.id
          : l.classId === raw.id
      )
      .map((l) => ({
        id: l.id,
        fullName: l.fullName,
        englishLevel: l.englishLevel,
        status: l.status,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    return {
      ...raw,
      individualLearnerName: individualLearner?.fullName ?? raw.individualLearnerName,
      schedules,
      enrolledLearners,
    };
  }

  function buildClassRecord(
    id: string,
    input: SaveClassInput,
    createdAt: string,
    updatedAt: string
  ): SchoolClass {
    const individualLearner =
      input.isIndividual && input.individualLearnerId
        ? (store.learners.find((l) => l.id === input.individualLearnerId) ?? null)
        : null;

    const fallbackTime =
      normalizeSessionTimeTo24h(input.sessionTime) ||
      (input.sessionTime ?? "").trim();

    const schedules: ClassScheduleSlot[] = Array.from(
      new Map(input.schedules.map((s) => [s.dayOfWeek, s])).values()
    )
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
      .map((s, idx) => {
        const teacher = s.teacherId
          ? (store.teachers.find((t) => t.id === s.teacherId) ?? null)
          : null;
        const slotTime =
          normalizeSessionTimeTo24h(s.sessionTime ?? fallbackTime) ||
          (s.sessionTime ?? fallbackTime).trim();
        const slotPeriod =
          deriveTimePeriodFromTime(slotTime) ??
          s.timePeriod ??
          input.timePeriod ??
          null;
        return {
          id: `${id}-sch-${idx + 1}`,
          dayOfWeek: s.dayOfWeek,
          teacherId: teacher?.id ?? s.teacherId ?? null,
          teacherName: teacher?.fullName ?? "Unassigned",
          timePeriod: slotPeriod,
          sessionTime: slotTime,
        };
      });

    const firstScheduledWithTime = schedules.find((s) => s.sessionTime);
    const classSessionTime = firstScheduledWithTime?.sessionTime ?? fallbackTime;
    const classTimePeriod =
      deriveTimePeriodFromTime(classSessionTime) ??
      firstScheduledWithTime?.timePeriod ??
      input.timePeriod ??
      null;

    return {
      id,
      name: input.name.trim(),
      isIndividual: Boolean(input.isIndividual),
      individualLearnerId:
        input.isIndividual && input.individualLearnerId
          ? input.individualLearnerId
          : null,
      individualLearnerName: individualLearner?.fullName ?? null,
      cefrLevel: input.cefrLevel ?? null,
      sessionsPerWeek: input.sessionsPerWeek,
      timePeriod: classTimePeriod,
      sessionTime: classSessionTime,
      isActive: input.isActive ?? true,
      schedules,
      enrolledLearners: [],
      createdAt,
      updatedAt,
    };
  }

  return {
    async list(filters?: { activeOnly?: boolean }): Promise<SchoolClass[]> {
      return store.classes
        .filter((c) => (filters?.activeOnly ? c.isActive : true))
        .map(hydrateClass)
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async get(id: string): Promise<SchoolClass | null> {
      const found = store.classes.find((c) => c.id === id);
      return found ? hydrateClass(found) : null;
    },

    async create(input: SaveClassInput): Promise<SchoolClass> {
      const normalized = input.name.trim().toLowerCase();
      if (store.classes.some((c) => c.name.trim().toLowerCase() === normalized)) {
        throw new Error(`A class named "${input.name.trim()}" already exists.`);
      }
      const now = new Date().toISOString() || getTodayIsoInParis();
      const id = `cls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const created = buildClassRecord(id, input, now, now);
      store.classes.push(created);
      return hydrateClass(created);
    },

    async update(id: string, input: SaveClassInput): Promise<SchoolClass> {
      const idx = store.classes.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error("Class not found.");
      const normalized = input.name.trim().toLowerCase();
      if (
        store.classes.some(
          (c) => c.id !== id && c.name.trim().toLowerCase() === normalized
        )
      ) {
        throw new Error(`A class named "${input.name.trim()}" already exists.`);
      }
      const existing = store.classes[idx];
      const updated = buildClassRecord(
        id,
        input,
        existing.createdAt,
        new Date().toISOString()
      );
      store.classes[idx] = updated;
      for (const l of store.learners) {
        if (l.classId === id) {
          l.className = updated.name;
        }
      }
      return hydrateClass(updated);
    },

    async remove(id: string): Promise<void> {
      const idx = store.classes.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error("Class not found.");
      store.classes.splice(idx, 1);
      for (const l of store.learners) {
        if (l.classId === id) {
          l.classId = null;
          l.className = null;
        }
      }
    },
  };
}
