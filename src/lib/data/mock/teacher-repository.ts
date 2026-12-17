import { getDaysLeft } from "@/lib/domain/renewal";
import { formatTeacherPhone } from "@/lib/domain/phone-codes";
import type {
  CreateTeacherInput,
  LearnerOverview,
  PaginatedResult,
  Teacher,
  TeacherDetail,
  TeacherRepository,
  UpdateTeacherInput,
} from "@/lib/data/types";
import type { TeacherFilters, TeacherStatus } from "@/lib/validation/teacher";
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

function sortTeachers(
  items: Teacher[],
  sortField: TeacherFilters["sortField"],
  sortDir: TeacherFilters["sortDir"]
): Teacher[] {
  const factor = sortDir === "asc" ? 1 : -1;
  const collator = new Intl.Collator("en", {
    numeric: true,
    sensitivity: "base",
  });

  return [...items].sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case "name":
        comparison = collator.compare(a.fullName, b.fullName);
        break;
      case "email":
        comparison = collator.compare(a.email, b.email);
        break;
      case "phone":
        comparison = collator.compare(
          formatTeacherPhone(a.phoneCountryCode, a.phoneNumber),
          formatTeacherPhone(b.phoneCountryCode, b.phoneNumber)
        );
        break;
      case "status":
        comparison = collator.compare(a.status, b.status);
        break;
    }
    if (comparison === 0) {
      comparison = collator.compare(a.fullName, b.fullName);
    }
    return comparison * factor;
  });
}

export function createMockTeacherRepository(
  customStore?: MockStore
): TeacherRepository {
  const store = customStore ?? getSharedMockStore();

  return {
    async list(filters: TeacherFilters): Promise<PaginatedResult<Teacher>> {
      const filtered = store.teachers.filter((teacher) => {
        if (filters.q) {
          const q = filters.q.toLowerCase();
          const fullPhone = formatTeacherPhone(
            teacher.phoneCountryCode,
            teacher.phoneNumber
          ).toLowerCase();
          const matches =
            teacher.fullName.toLowerCase().includes(q) ||
            teacher.email.toLowerCase().includes(q) ||
            fullPhone.includes(q);
          if (!matches) return false;
        }
        if (filters.level && !teacher.classesTaught.includes(filters.level)) {
          return false;
        }
        if (filters.status && teacher.status !== filters.status) {
          return false;
        }
        return true;
      });

      const sorted = sortTeachers(filtered, filters.sortField, filters.sortDir);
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

    async get(id: string): Promise<TeacherDetail | null> {
      const teacher = store.teachers.find((t) => t.id === id);
      if (!teacher) return null;

      const collator = new Intl.Collator("en", {
        numeric: true,
        sensitivity: "base",
      });

      const assignedLearners: LearnerOverview[] = store.learners
        .filter(
          (l) =>
            l.status !== "churn" &&
            teacher.classesTaught.includes(l.englishLevel)
        )
        .map((l) => ({
          ...l,
          daysLeft: getDaysLeft(l.renewalDate),
        }))
        .sort((a, b) => collator.compare(a.fullName, b.fullName));

      return {
        ...teacher,
        classesTaught: [...teacher.classesTaught],
        paymentMethods: teacher.paymentMethods.map((pm) => ({ ...pm })),
        specialties: [...teacher.specialties],
        assignedLearners,
      };
    },

    async create(input: CreateTeacherInput): Promise<Teacher> {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (
        store.teachers.some((t) => t.email.toLowerCase() === normalizedEmail)
      ) {
        throw new Error("A teacher with this email address already exists.");
      }

      const teacher: Teacher = {
        id: `teacher-${crypto.randomUUID().slice(0, 8)}`,
        profileId: null,
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        phoneCountryCode: input.phoneCountryCode.trim(),
        phoneNumber: input.phoneNumber.trim(),
        countryCode: input.countryCode.toUpperCase(),
        classesTaught: [...input.classesTaught],
        paymentMethods: input.paymentMethods.map((pm) => ({
          method: pm.method,
          phoneNumber: pm.phoneNumber.trim(),
        })),
        specialties: [],
        status: input.status,
      };

      store.teachers.unshift(teacher);
      return teacher;
    },

    async update(id: string, input: UpdateTeacherInput): Promise<Teacher> {
      const idx = store.teachers.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error("Teacher not found.");
      const existing = store.teachers[idx];

      if (input.email) {
        const normalizedEmail = input.email.trim().toLowerCase();
        const conflict = store.teachers.some(
          (t) => t.id !== id && t.email.toLowerCase() === normalizedEmail
        );
        if (conflict) {
          throw new Error("A teacher with this email address already exists.");
        }
      }

      const updated: Teacher = {
        ...existing,
        fullName: input.fullName?.trim() ?? existing.fullName,
        email: input.email?.trim().toLowerCase() ?? existing.email,
        phoneCountryCode:
          input.phoneCountryCode?.trim() ?? existing.phoneCountryCode,
        phoneNumber: input.phoneNumber?.trim() ?? existing.phoneNumber,
        countryCode: input.countryCode?.toUpperCase() ?? existing.countryCode,
        classesTaught: input.classesTaught
          ? [...input.classesTaught]
          : existing.classesTaught,
        paymentMethods: input.paymentMethods
          ? input.paymentMethods.map((pm) => ({
              method: pm.method,
              phoneNumber: pm.phoneNumber.trim(),
            }))
          : existing.paymentMethods,
        status: input.status ?? existing.status,
      };

      store.teachers[idx] = updated;

      // Sync teacherName on assigned learners if fullName changed
      if (updated.fullName !== existing.fullName) {
        for (const learner of store.learners) {
          if (learner.teacherId === id) {
            learner.teacherName = updated.fullName;
          }
        }
      }

      return updated;
    },

    async changeStatus(id: string, status: TeacherStatus): Promise<Teacher> {
      return this.update(id, { status });
    },

    async remove(id: string): Promise<void> {
      const idx = store.teachers.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error("Teacher not found.");
      store.teachers.splice(idx, 1);

      for (const learner of store.learners) {
        if (learner.teacherId === id) {
          learner.teacherId = null;
          learner.teacherName = null;
        }
      }
    },
  };
}
