import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createMockAttendanceRepository } from "@/lib/data/mock/attendance-repository";
import { createMockCheckinRepository } from "@/lib/data/mock/checkin-repository";
import { createMockClassRepository } from "@/lib/data/mock/class-repository";
import {
  createMockFinanceRepository,
  type FinanceRepository,
} from "@/lib/data/mock/finance-repository";
import { createMockFinanceOperationsRepository } from "@/lib/data/mock/finance-operations-repository";
import { createMockTeacherPayrollRepository } from "@/lib/data/mock/teacher-payroll-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createMockOperationsRepository } from "@/lib/data/mock/operations-repository";
import { createMockTeacherRepository } from "@/lib/data/mock/teacher-repository";
import { createSupabaseAttendanceRepository } from "@/lib/data/supabase/attendance-repository";
import { createSupabaseCheckinRepository } from "@/lib/data/supabase/checkin-repository";
import { createSupabaseClassRepository } from "@/lib/data/supabase/class-repository";
import { createSupabaseFinanceOperationsRepository } from "@/lib/data/supabase/finance-operations-repository";
import { createSupabaseTeacherPayrollRepository } from "@/lib/data/supabase/teacher-payroll-repository";
import { createSupabaseFinanceRepository } from "@/lib/data/supabase/finance-repository";
import { createSupabaseLearnerRepository } from "@/lib/data/supabase/learner-repository";
import { createSupabaseOperationsRepository } from "@/lib/data/supabase/operations-repository";
import { createSupabaseTeacherRepository } from "@/lib/data/supabase/teacher-repository";
import type {
  AttendanceRepository,
  CheckinRepository,
  ClassRepository,
  FinanceOperationsRepository,
  LearnerRepository,
  OperationsRepository,
  TeacherPayrollRepository,
  TeacherRepository,
} from "@/lib/data/types";

function shouldUseSupabase(explicitClient?: SupabaseClient<Database>): boolean {
  if (process.env.DATA_SOURCE === "mock" || process.env.VITEST) {
    return false;
  }
  return Boolean(explicitClient);
}

export function getLearnerRepository(
  client?: SupabaseClient<Database>
): LearnerRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseLearnerRepository(client);
  }
  return createMockLearnerRepository();
}

export function getTeacherRepository(
  client?: SupabaseClient<Database>
): TeacherRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseTeacherRepository(client);
  }
  return createMockTeacherRepository();
}

export function getFinanceRepository(
  client?: SupabaseClient<Database>
): FinanceRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseFinanceRepository(client);
  }
  return createMockFinanceRepository();
}

export function getOperationsRepository(
  client?: SupabaseClient<Database>
): OperationsRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseOperationsRepository(client);
  }
  return createMockOperationsRepository();
}

export function getFinanceOperationsRepository(
  client?: SupabaseClient<Database>
): FinanceOperationsRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseFinanceOperationsRepository(client);
  }
  return createMockFinanceOperationsRepository();
}

export function getTeacherPayrollRepository(
  client?: SupabaseClient<Database>
): TeacherPayrollRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseTeacherPayrollRepository(client);
  }
  return createMockTeacherPayrollRepository();
}

export function getAttendanceRepository(
  client?: SupabaseClient<Database>
): AttendanceRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseAttendanceRepository(client);
  }
  return createMockAttendanceRepository();
}

export function getClassRepository(
  client?: SupabaseClient<Database>
): ClassRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseClassRepository(client);
  }
  return createMockClassRepository();
}

export function getCheckinRepository(
  client?: SupabaseClient<Database>
): CheckinRepository {
  if (shouldUseSupabase(client) && client) {
    return createSupabaseCheckinRepository(client);
  }
  return createMockCheckinRepository();
}
