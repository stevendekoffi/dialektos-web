import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";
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
import {
  mapOverviewRow,
  mapTeacherRow,
  sanitizePostgrestOrTerm,
} from "@/lib/data/supabase/mappers";

const TEACHER_SORT_COLUMN_MAP: Record<TeacherFilters["sortField"], string> = {
  name: "full_name",
  email: "email",
  phone: "phone_number",
  status: "status",
};

export function createSupabaseTeacherRepository(
  supabase: SupabaseClient<Database>
): TeacherRepository {
  async function fetchPaymentMethodsMap(
    teacherIds: string[]
  ): Promise<Map<string, Tables<"teacher_payment_methods">[]>> {
    const map = new Map<string, Tables<"teacher_payment_methods">[]>();
    if (teacherIds.length === 0) return map;

    const { data, error } = await supabase
      .from("teacher_payment_methods")
      .select("*")
      .in("teacher_id", teacherIds);

    if (error) {
      throw new Error(
        `Failed to fetch teacher payment methods: ${error.message}`
      );
    }

    for (const row of data ?? []) {
      const list = map.get(row.teacher_id) ?? [];
      list.push(row);
      map.set(row.teacher_id, list);
    }

    return map;
  }

  async function getTeacherRecord(id: string): Promise<Teacher | null> {
    const { data, error } = await supabase
      .from("teachers")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch teacher: ${error.message}`);
    }
    if (!data) return null;

    const methodsMap = await fetchPaymentMethodsMap([data.id]);
    return mapTeacherRow(data, methodsMap.get(data.id) ?? []);
  }

  return {
    async list(filters: TeacherFilters): Promise<PaginatedResult<Teacher>> {
      const sortColumn =
        TEACHER_SORT_COLUMN_MAP[filters.sortField] ?? "full_name";
      const ascending = filters.sortDir === "asc";

      let query = supabase.from("teachers").select("*", { count: "exact" });

      if (filters.q) {
        const safeTerm = sanitizePostgrestOrTerm(filters.q);
        if (safeTerm) {
          query = query.or(
            `full_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%,phone_number.ilike.%${safeTerm}%`
          );
        }
      }

      if (filters.level) {
        query = query.contains("classes_taught", [filters.level]);
      }

      if (filters.status) {
        query = query.eq("status", filters.status);
      }

      query = query.order(sortColumn, { ascending });
      if (sortColumn !== "full_name") {
        query = query.order("full_name", { ascending: true });
      }

      const from = (Math.max(1, filters.page) - 1) * filters.size;
      const to = from + filters.size - 1;
      const { data, count, error } = await query.range(from, to);

      if (error) {
        throw new Error(`Failed to list teachers: ${error.message}`);
      }

      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);

      const rows = data ?? [];
      const methodsMap = await fetchPaymentMethodsMap(rows.map((r) => r.id));

      return {
        items: rows.map((row) =>
          mapTeacherRow(row, methodsMap.get(row.id) ?? [])
        ),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
      };
    },

    async get(id: string): Promise<TeacherDetail | null> {
      const teacher = await getTeacherRecord(id);
      if (!teacher) return null;

      let assignedLearners: LearnerOverview[] = [];
      if (teacher.classesTaught.length > 0) {
        const { data: learnerRows, error: learnerError } = await supabase
          .from("learners_overview")
          .select("*")
          .in("english_level", teacher.classesTaught)
          .neq("status", "churn")
          .order("full_name", { ascending: true });

        if (learnerError) {
          throw new Error(
            `Failed to fetch assigned learners: ${learnerError.message}`
          );
        }

        assignedLearners = (learnerRows ?? []).map(mapOverviewRow);
      }

      return {
        ...teacher,
        assignedLearners,
      };
    },

    async create(input: CreateTeacherInput): Promise<Teacher> {
      const { data, error } = await supabase
        .from("teachers")
        .insert({
          full_name: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
          phone_country_code: input.phoneCountryCode.trim(),
          phone_number: input.phoneNumber.trim(),
          country_code: input.countryCode.trim().toUpperCase(),
          classes_taught: Array.from(new Set(input.classesTaught)),
          specialties: [],
          status: input.status,
        })
        .select("*")
        .single();

      if (error || !data) {
        if (error?.code === "23505") {
          throw new Error("A teacher with this email address already exists.");
        }
        throw new Error(error?.message || "Failed to create teacher.");
      }

      const methods = input.paymentMethods.map((pm) => ({
        method: pm.method,
        phoneNumber: pm.phoneNumber.trim(),
      }));

      if (methods.length > 0) {
        const { error: pmError } = await supabase.rpc(
          "replace_teacher_payment_methods",
          {
            p_teacher_id: data.id,
            p_methods: methods,
          }
        );
        if (pmError) {
          throw new Error(pmError.message);
        }
      }

      const created = await getTeacherRecord(data.id);
      if (!created) {
        throw new Error("Teacher not found after creation.");
      }
      return created;
    },

    async update(id: string, input: UpdateTeacherInput): Promise<Teacher> {
      const patch: Database["public"]["Tables"]["teachers"]["Update"] = {};
      if (input.fullName !== undefined) {
        patch.full_name = input.fullName.trim();
      }
      if (input.email !== undefined) {
        patch.email = input.email.trim().toLowerCase();
      }
      if (input.phoneCountryCode !== undefined) {
        patch.phone_country_code = input.phoneCountryCode.trim();
      }
      if (input.phoneNumber !== undefined) {
        patch.phone_number = input.phoneNumber.trim();
      }
      if (input.countryCode !== undefined) {
        patch.country_code = input.countryCode.trim().toUpperCase();
      }
      if (input.classesTaught !== undefined) {
        patch.classes_taught = Array.from(new Set(input.classesTaught));
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }

      if (Object.keys(patch).length > 0) {
        const { error } = await supabase
          .from("teachers")
          .update(patch)
          .eq("id", id);

        if (error) {
          if (error.code === "23505") {
            throw new Error(
              "A teacher with this email address already exists."
            );
          }
          throw new Error(error.message);
        }
      }

      if (input.paymentMethods !== undefined) {
        const methods = input.paymentMethods.map((pm) => ({
          method: pm.method,
          phoneNumber: pm.phoneNumber.trim(),
        }));
        const { error: pmError } = await supabase.rpc(
          "replace_teacher_payment_methods",
          {
            p_teacher_id: id,
            p_methods: methods,
          }
        );
        if (pmError) {
          throw new Error(pmError.message);
        }
      }

      const updated = await getTeacherRecord(id);
      if (!updated) {
        throw new Error("Teacher not found.");
      }
      return updated;
    },

    async changeStatus(id: string, status: TeacherStatus): Promise<Teacher> {
      return this.update(id, { status });
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from("teachers").delete().eq("id", id);
      if (error) {
        throw new Error(error.message);
      }
    },
  };
}
