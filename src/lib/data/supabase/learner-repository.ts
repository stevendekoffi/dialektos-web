import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";
import type {
  Company,
  CreateLearnerInput,
  CreatePlanInput,
  LearnerDetail,
  LearnerOverview,
  LearnerRepository,
  LearnerStatusCounts,
  PaginatedResult,
  Plan,
  RenewSubscriptionInput,
  Teacher,
  UpdateLearnerInput,
  UpdatePlanInput,
  UpdateSubscriptionInput,
} from "@/lib/data/types";
import type { LearnerStatus } from "@/lib/domain/status";
import type { LearnerFilters, LearnerSortField } from "@/lib/validation/filters";
import {
  isUuid,
  mapEventRow,
  mapOverviewRow,
  mapPlanRow,
  mapSubscriptionRow,
  mapTeacherRow,
  sanitizePostgrestOrTerm,
  slugifyPlanName,
} from "@/lib/data/supabase/mappers";

const SORT_COLUMN_MAP: Record<LearnerSortField, string> = {
  name: "full_name",
  email: "email",
  english_level: "english_level",
  plan: "plan_name",
  days_left: "days_left",
  enrolled_at: "enrolled_at",
  country_code: "country_code",
  status: "status",
};

function applyOverviewFilters<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends { or: any; eq: any; gte: any; lte: any; lt: any; gt: any },
>(
  query: T,
  filters: Partial<
    Omit<LearnerFilters, "page" | "size" | "sortField" | "sortDir">
  >,
  options: { includeStatus?: boolean; includeRenewal?: boolean } = {}
): T {
  let q = query;

  if (filters.q) {
    const safeTerm = sanitizePostgrestOrTerm(filters.q);
    if (safeTerm) {
      q = q.or(
        `full_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%,company_name.ilike.%${safeTerm}%`
      );
    }
  }

  if (filters.level) {
    q = q.eq("english_level", filters.level);
  }

  if (filters.plan) {
    q = isUuid(filters.plan)
      ? q.eq("plan_id", filters.plan)
      : q.eq("plan_slug", filters.plan);
  }

  if (filters.country) {
    q = q.eq("country_code", filters.country.toUpperCase());
  }

  if (options.includeStatus !== false && filters.status) {
    q = q.eq("status", filters.status);
  }

  if (options.includeRenewal !== false && filters.renewal) {
    // Only active learners have an active renewal countdown
    q = q.eq("status", "active");
    if (filters.renewal === "urgent") {
      q = q.gte("days_left", 0).lte("days_left", 7);
    } else if (filters.renewal === "expired") {
      q = q.lt("days_left", 0);
    } else if (filters.renewal === "normal") {
      q = q.gt("days_left", 7);
    }
  }

  return q;
}

export function createSupabaseLearnerRepository(
  supabase: SupabaseClient<Database>
): LearnerRepository {
  async function getOverviewById(id: string): Promise<LearnerOverview> {
    const { data, error } = await supabase
      .from("learners_overview")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Learner not found.");
    }

    return mapOverviewRow(data);
  }

  return {
    async list(filters: LearnerFilters): Promise<PaginatedResult<LearnerOverview>> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "full_name";
      const ascending = filters.sortDir === "asc";

      let query = supabase
        .from("learners_overview")
        .select("*", { count: "exact" });

      query = applyOverviewFilters(query, filters, {
        includeStatus: true,
        includeRenewal: true,
      });
      query = query.order(sortColumn, { ascending });
      if (sortColumn === "enrolled_at") {
        query = query.order("created_at", { ascending });
      }
      if (sortColumn !== "full_name") {
        query = query.order("full_name", { ascending: true });
      }

      const from = (Math.max(1, filters.page) - 1) * filters.size;
      const to = from + filters.size - 1;
      const { data, count, error } = await query.range(from, to);

      if (error) {
        throw new Error(`Failed to list learners: ${error.message}`);
      }

      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);

      if (safePage !== filters.page && total > 0) {
        const clampedFrom = (safePage - 1) * filters.size;
        const clampedTo = clampedFrom + filters.size - 1;
        let retryQuery = supabase
          .from("learners_overview")
          .select("*")
          .order(sortColumn, { ascending });
        retryQuery = applyOverviewFilters(retryQuery, filters, {
          includeStatus: true,
          includeRenewal: true,
        });
        if (sortColumn !== "full_name") {
          retryQuery = retryQuery.order("full_name", { ascending: true });
        }
        const retry = await retryQuery.range(clampedFrom, clampedTo);
        if (retry.error) {
          throw new Error(`Failed to list learners: ${retry.error.message}`);
        }
        return {
          items: (retry.data ?? []).map(mapOverviewRow),
          total,
          page: safePage,
          size: filters.size,
          totalPages,
        };
      }

      return {
        items: (data ?? []).map(mapOverviewRow),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
      };
    },

    async counts(
      filters?: Omit<
        LearnerFilters,
        "status" | "page" | "size" | "sortField" | "sortDir"
      >
    ): Promise<LearnerStatusCounts> {
      const base = filters ?? { q: "" };

      const makeCountQuery = () =>
        applyOverviewFilters(
          supabase
            .from("learners_overview")
            .select("*", { count: "exact", head: true }),
          base,
          { includeStatus: false, includeRenewal: false }
        );

      const [allRes, activeRes, pausedRes, churnRes, urgentRes, expiredRes] =
        await Promise.all([
          makeCountQuery(),
          makeCountQuery().eq("status", "active"),
          makeCountQuery().eq("status", "paused"),
          makeCountQuery().eq("status", "churn"),
          makeCountQuery()
            .eq("status", "active")
            .gte("days_left", 0)
            .lte("days_left", 7),
          makeCountQuery().eq("status", "active").lt("days_left", 0),
        ]);

      const firstError =
        allRes.error ||
        activeRes.error ||
        pausedRes.error ||
        churnRes.error ||
        urgentRes.error ||
        expiredRes.error;
      if (firstError) {
        throw new Error(`Failed to compute learner counts: ${firstError.message}`);
      }

      return {
        all: allRes.count ?? 0,
        active: activeRes.count ?? 0,
        paused: pausedRes.count ?? 0,
        churn: churnRes.count ?? 0,
        urgent: urgentRes.count ?? 0,
        expired: expiredRes.count ?? 0,
      };
    },

    async get(id: string): Promise<LearnerDetail | null> {
      const { data: overviewRow, error: overviewError } = await supabase
        .from("learners_overview")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (overviewError) {
        throw new Error(`Failed to fetch learner: ${overviewError.message}`);
      }
      if (!overviewRow) return null;

      const [subsRes, eventsRes] = await Promise.all([
        supabase
          .from("subscriptions")
          .select("*, plans(name, slug)")
          .eq("learner_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("learner_events")
          .select("*")
          .eq("learner_id", id)
          .order("created_at", { ascending: false }),
      ]);

      if (subsRes.error) {
        throw new Error(`Failed to fetch subscriptions: ${subsRes.error.message}`);
      }
      if (eventsRes.error) {
        throw new Error(`Failed to fetch learner events: ${eventsRes.error.message}`);
      }

      const overview = mapOverviewRow(overviewRow);
      const subscriptions = (subsRes.data ?? []).map((row) => {
        const joinedPlan = Array.isArray(row.plans) ? row.plans[0] : row.plans;
        return mapSubscriptionRow(row, joinedPlan);
      });
      const events = (eventsRes.data ?? []).map(mapEventRow);

      return {
        ...overview,
        subscriptions,
        events,
      };
    },

    async create(
      input: CreateLearnerInput,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { data: learnerId, error } = await supabase.rpc("enroll_learner", {
        p_full_name: input.fullName,
        p_email: input.email,
        p_english_level: input.englishLevel,
        p_plan_id: input.planId,
        p_country_code: input.countryCode.toUpperCase(),
        p_status: input.status,
        p_company_name: input.companyName?.trim() || undefined,
        p_teacher_id: input.teacherId || undefined,
        p_enrolled_at: input.enrolledAt?.trim() || undefined,
        p_renewal_date: input.renewalDate,
        p_payment_mode: input.paymentMode ?? "full",
        p_paid_amount_fcfa: input.paidAmountFcfa,
        p_second_payment_due_date: input.secondPaymentDueDate?.trim() || undefined,
        p_notes: input.notes ?? "",
        p_actor_name: actorName,
        p_discount_type: input.discountType ?? "none",
        p_discount_value: input.discountValue ?? 0,
        p_phone_country_code: input.phoneCountryCode?.trim() ?? "",
        p_phone_number: input.phoneNumber?.trim() ?? "",
        p_churned_at: input.churnedAt?.trim() || undefined,
        p_paused_at: input.pausedAt?.trim() || undefined,
        p_pause_days: input.pauseDays ?? undefined,
        p_pause_until: input.pauseUntil?.trim() || undefined,
      });

      if (error || !learnerId) {
        if (error?.code === "23505") {
          throw new Error("A learner with this email address already exists.");
        }
        throw new Error(error?.message || "Failed to enroll learner.");
      }

      if (input.classId) {
        const { error: classErr } = await supabase
          .from("learners")
          .update({ class_id: input.classId })
          .eq("id", learnerId);
        if (classErr) {
          throw new Error(
            `Learner created but failed to assign class: ${classErr.message}`
          );
        }
      }

      return getOverviewById(learnerId);
    },

    async update(
      id: string,
      input: UpdateLearnerInput,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const hasPhoneUpdate =
        input.phoneCountryCode !== undefined || input.phoneNumber !== undefined;
      const { error } = await supabase.rpc("update_learner_record", {
        p_learner_id: id,
        p_full_name: input.fullName?.trim() || undefined,
        p_email: input.email?.trim().toLowerCase() || undefined,
        p_english_level: input.englishLevel,
        p_country_code: input.countryCode?.toUpperCase(),
        p_status: input.status,
        p_company_name: input.companyName?.trim() || undefined,
        p_set_company: input.companyName !== undefined,
        p_teacher_id: input.teacherId || undefined,
        p_set_teacher: input.teacherId !== undefined,
        p_enrolled_at: input.enrolledAt?.trim() || undefined,
        p_renewal_date: input.renewalDate,
        p_plan_id: input.planId,
        p_notes: input.notes,
        p_actor_name: actorName,
        p_phone_country_code: input.phoneCountryCode?.trim() ?? undefined,
        p_phone_number: input.phoneNumber?.trim() ?? undefined,
        p_set_phone: hasPhoneUpdate,
        p_churned_at: input.churnedAt?.trim() || undefined,
        p_paused_at: input.pausedAt?.trim() || undefined,
        p_pause_days: input.pauseDays ?? undefined,
        p_pause_until: input.pauseUntil?.trim() || undefined,
      });

      if (error) {
        if (error.code === "23505") {
          throw new Error("A learner with this email address already exists.");
        }
        throw new Error(error.message);
      }

      if (input.classId !== undefined) {
        const { error: classErr } = await supabase
          .from("learners")
          .update({ class_id: input.classId || null })
          .eq("id", id);
        if (classErr) {
          throw new Error(
            `Failed to update learner class: ${classErr.message}`
          );
        }
      }

      return getOverviewById(id);
    },

    async changeStatus(
      id: string,
      status: LearnerStatus,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      return this.update(id, { status }, actorName);
    },

    async pauseLearner(
      id: string,
      input,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { error } = await supabase.rpc("pause_learner", {
        p_learner_id: id,
        p_paused_at: input.pausedAt?.trim() || undefined,
        p_pause_days: input.pauseDays ?? undefined,
        p_pause_until: input.pauseUntil?.trim() || undefined,
        p_note: input.note?.trim() ?? "",
        p_actor_name: actorName,
      });
      if (error) {
        throw new Error(error.message);
      }
      return getOverviewById(id);
    },

    async resumeLearner(
      id: string,
      input,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { error } = await supabase.rpc("resume_learner", {
        p_learner_id: id,
        p_resume_date: input.resumeDate?.trim() || undefined,
        p_frozen_days_override: input.frozenDaysOverride ?? undefined,
        p_frozen_second_payment_days_override:
          input.frozenSecondPaymentDaysOverride ?? undefined,
        p_note: input.note?.trim() ?? "",
        p_actor_name: actorName,
      });
      if (error) {
        throw new Error(error.message);
      }
      return getOverviewById(id);
    },

    async churnLearner(
      id: string,
      input,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { error } = await supabase.rpc("churn_learner", {
        p_learner_id: id,
        p_churn_date: input.churnDate?.trim() || undefined,
        p_note: input.note?.trim() ?? "",
        p_actor_name: actorName,
      });
      if (error) {
        throw new Error(error.message);
      }
      return getOverviewById(id);
    },

    async renewSubscription(
      id: string,
      input: RenewSubscriptionInput,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { error } = await supabase.rpc("renew_learner_subscription", {
        p_learner_id: id,
        p_days: input.days,
        p_plan_id: input.planId || undefined,
        p_start_date: input.startDate?.trim() || undefined,
        p_payment_mode: input.paymentMode ?? "full",
        p_paid_amount_fcfa: input.paidAmountFcfa,
        p_second_payment_due_date: input.secondPaymentDueDate?.trim() || undefined,
        p_note: input.note?.trim() ?? "",
        p_actor_name: actorName,
        p_discount_type: input.discountType ?? "none",
        p_discount_value: input.discountValue ?? 0,
        p_english_level: input.englishLevel ?? undefined,
      });

      if (error) {
        throw new Error(error.message);
      }

      return getOverviewById(id);
    },

    async recordCompletion(
      learnerId: string,
      paymentDate?: string,
      actorName = "Hannah Richter"
    ): Promise<LearnerOverview> {
      const { error } = await supabase.rpc("record_installment_completion", {
        p_learner_id: learnerId,
        p_payment_date: paymentDate?.trim() || undefined,
        p_actor_name: actorName,
      });

      if (error) {
        throw new Error(error.message);
      }

      return getOverviewById(learnerId);
    },

    async updateSubscription(
      subscriptionId: string,
      input: UpdateSubscriptionInput,
      actorName = "Dialektos Staff"
    ): Promise<LearnerOverview> {
      const { data: learnerId, error } = await supabase.rpc(
        "update_subscription_transaction",
        {
          p_subscription_id: subscriptionId,
          p_plan_id: input.planId || undefined,
          p_start_date: input.startDate.trim(),
          p_renewal_date: input.renewalDate.trim(),
          p_paid_amount_fcfa: input.paidAmountFcfa,
          p_remaining_amount_fcfa: input.remainingAmountFcfa,
          p_second_payment_due_date:
            input.secondPaymentDueDate?.trim() || undefined,
          p_set_second_due: input.secondPaymentDueDate !== undefined,
          p_discount_type: input.discountType ?? "none",
          p_discount_value: input.discountValue ?? 0,
          p_note: input.note?.trim() ?? "",
          p_actor_name: actorName,
          p_cefr_level: input.cefrLevel ?? undefined,
          p_set_cefr_level: input.cefrLevel !== undefined,
        }
      );

      if (error || !learnerId) {
        throw new Error(
          error?.message || "Failed to update transaction record."
        );
      }

      return getOverviewById(learnerId);
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from("learners").delete().eq("id", id);
      if (error) {
        throw new Error(error.message);
      }
    },

    async exportRows(
      filters: Omit<LearnerFilters, "page" | "size">
    ): Promise<LearnerOverview[]> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "full_name";
      const ascending = filters.sortDir === "asc";

      let query = supabase.from("learners_overview").select("*");
      query = applyOverviewFilters(query, filters, {
        includeStatus: true,
        includeRenewal: true,
      });
      query = query.order(sortColumn, { ascending });
      if (sortColumn === "enrolled_at") {
        query = query.order("created_at", { ascending });
      }
      if (sortColumn !== "full_name") {
        query = query.order("full_name", { ascending: true });
      }

      const { data, error } = await query.range(0, 9999);
      if (error) {
        throw new Error(`Failed to export learners: ${error.message}`);
      }

      return (data ?? []).map(mapOverviewRow);
    },

    async listPlans(): Promise<Plan[]> {
      const { data, error } = await supabase
        .from("plans")
        .select("*")
        .order("price_fcfa", { ascending: true });

      if (error) {
        throw new Error(`Failed to list plans: ${error.message}`);
      }

      return (data ?? []).map(mapPlanRow);
    },

    async createPlan(input: CreatePlanInput): Promise<Plan> {
      const baseSlug = slugifyPlanName(input.name);
      const { data: existingSlugs } = await supabase
        .from("plans")
        .select("slug")
        .ilike("slug", `${baseSlug}%`);

      const slugSet = new Set((existingSlugs ?? []).map((r) => r.slug));
      let slug = baseSlug;
      let counter = 2;
      while (slugSet.has(slug)) {
        slug = `${baseSlug}-${counter}`;
        counter += 1;
      }

      const { data, error } = await supabase
        .from("plans")
        .insert({
          slug,
          name: input.name.trim(),
          description: input.description?.trim() ?? "",
          price_fcfa: Math.max(0, Math.round(input.priceAmount)),
          currency: "XOF",
          billing_period_days: Math.max(
            1,
            Math.min(730, Math.round(input.billingPeriodDays))
          ),
          calls_per_month: Math.max(
            1,
            Math.min(100, Math.round(input.sessionsPerMonth))
          ),
          is_active: input.isActive ?? true,
        })
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to create plan.");
      }

      return mapPlanRow(data);
    },

    async updatePlan(id: string, input: UpdatePlanInput): Promise<Plan> {
      const patch: Database["public"]["Tables"]["plans"]["Update"] = {};
      if (input.name !== undefined) {
        patch.name = input.name.trim();
      }
      if (input.description !== undefined) {
        patch.description = input.description.trim();
      }
      if (input.priceAmount !== undefined) {
        patch.price_fcfa = Math.max(0, Math.round(input.priceAmount));
      }
      if (input.billingPeriodDays !== undefined) {
        patch.billing_period_days = Math.max(
          1,
          Math.min(730, Math.round(input.billingPeriodDays))
        );
      }
      if (input.sessionsPerMonth !== undefined) {
        patch.calls_per_month = Math.max(
          1,
          Math.min(100, Math.round(input.sessionsPerMonth))
        );
      }
      if (input.isActive !== undefined) {
        patch.is_active = input.isActive;
      }

      const { data, error } = await supabase
        .from("plans")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Plan not found.");
      }

      return mapPlanRow(data);
    },

    async updatePlanPrice(id: string, priceAmount: number): Promise<Plan> {
      return this.updatePlan(id, { priceAmount });
    },

    async listCompanies(): Promise<Company[]> {
      const { data, error } = await supabase
        .from("learners")
        .select("company_name, country_code")
        .not("company_name", "is", null)
        .order("company_name", { ascending: true });

      if (error) {
        throw new Error(`Failed to list companies: ${error.message}`);
      }

      const seen = new Map<string, Company>();
      for (const row of data ?? []) {
        const name = row.company_name?.trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.set(key, {
            id: key,
            name,
            domain: "",
            countryCode: row.country_code.trim().toUpperCase(),
          });
        }
      }

      return Array.from(seen.values());
    },

    async listTeachers(): Promise<Teacher[]> {
      const [teachersRes, methodsRes] = await Promise.all([
        supabase
          .from("teachers")
          .select("*")
          .order("full_name", { ascending: true }),
        supabase.from("teacher_payment_methods").select("*"),
      ]);

      if (teachersRes.error) {
        throw new Error(`Failed to list teachers: ${teachersRes.error.message}`);
      }
      if (methodsRes.error) {
        throw new Error(
          `Failed to list teacher payment methods: ${methodsRes.error.message}`
        );
      }

      const methodsByTeacher = new Map<
        string,
        Tables<"teacher_payment_methods">[]
      >();
      for (const pm of methodsRes.data ?? []) {
        const list = methodsByTeacher.get(pm.teacher_id) ?? [];
        list.push(pm);
        methodsByTeacher.set(pm.teacher_id, list);
      }

      return (teachersRes.data ?? []).map((row) =>
        mapTeacherRow(row, methodsByTeacher.get(row.id) ?? [])
      );
    },

    async listCountries(): Promise<string[]> {
      const { data, error } = await supabase
        .from("learners")
        .select("country_code");

      if (error) {
        throw new Error(`Failed to list countries: ${error.message}`);
      }

      return Array.from(
        new Set((data ?? []).map((r) => r.country_code.trim().toUpperCase()))
      ).sort();
    },
  };
}
