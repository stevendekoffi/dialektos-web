import { z } from "zod";
import { CEFR_LEVELS, type CefrLevel } from "@/lib/domain/cefr";
import { LEARNER_STATUSES, type LearnerStatus } from "@/lib/domain/status";

export const SORT_FIELDS = [
  "name",
  "email",
  "english_level",
  "plan",
  "days_left",
  "enrolled_at",
  "country_code",
  "status",
] as const;

export const RENEWAL_FILTERS = ["urgent", "expired", "normal"] as const;

export type LearnerSortField = (typeof SORT_FIELDS)[number];
export type SortDirection = "asc" | "desc";
export type PageSize = 10 | 25 | 50;
export type RenewalFilter = (typeof RENEWAL_FILTERS)[number];

export const PAGE_SIZES: readonly PageSize[] = [10, 25, 50] as const;

export interface LearnerFilters {
  q: string;
  level?: CefrLevel;
  plan?: string;
  country?: string;
  status?: LearnerStatus;
  renewal?: RenewalFilter;
  sortField: LearnerSortField;
  sortDir: SortDirection;
  page: number;
  size: PageSize;
}

export const DEFAULT_LEARNER_FILTERS: LearnerFilters = {
  q: "",
  status: "active",
  sortField: "enrolled_at",
  sortDir: "desc",
  page: 1,
  size: 10,
};

const levelSchema = z.enum(CEFR_LEVELS);
const statusSchema = z.enum(LEARNER_STATUSES);
const renewalSchema = z.enum(RENEWAL_FILTERS);

function firstParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseSortParam(raw?: string): {
  sortField: LearnerSortField;
  sortDir: SortDirection;
} {
  if (!raw) return { sortField: "enrolled_at", sortDir: "desc" };
  const [field, dir] = raw.split(".");
  const isKnownField = SORT_FIELDS.includes(field as LearnerSortField);
  if (!isKnownField) {
    return { sortField: "enrolled_at", sortDir: "desc" };
  }
  const validField = field as LearnerSortField;
  const validDir: SortDirection = dir === "desc" ? "desc" : "asc";
  return { sortField: validField, sortDir: validDir };
}

export function formatSortParam(
  field: LearnerSortField,
  dir: SortDirection
): string {
  return `${field}.${dir}`;
}

export function parseLearnerFilters(
  rawParams: Record<string, string | string[] | undefined>
): LearnerFilters {
  const q = (firstParam(rawParams.q) ?? "").trim().slice(0, 120);

  const rawLevel = firstParam(rawParams.level);
  const parsedLevel = levelSchema.safeParse(rawLevel);
  const level = parsedLevel.success ? parsedLevel.data : undefined;

  const rawPlan = firstParam(rawParams.plan)?.trim();
  const plan = rawPlan && rawPlan !== "all" ? rawPlan : undefined;

  const rawCountry = firstParam(rawParams.country)?.trim().toUpperCase();
  const country =
    rawCountry && rawCountry !== "ALL" && /^[A-Z]{2}$/.test(rawCountry)
      ? rawCountry
      : undefined;

  const rawStatus = firstParam(rawParams.status)?.trim().toLowerCase();
  let status: LearnerStatus | undefined;
  if (rawStatus === undefined) {
    // Default landing status is "active"
    status = "active";
  } else if (rawStatus === "all") {
    status = undefined;
  } else {
    const parsedStatus = statusSchema.safeParse(rawStatus);
    status = parsedStatus.success ? parsedStatus.data : "active";
  }

  const rawRenewal = firstParam(rawParams.renewal)?.trim().toLowerCase();
  const parsedRenewal = renewalSchema.safeParse(rawRenewal);
  const renewal = parsedRenewal.success ? parsedRenewal.data : undefined;

  const { sortField, sortDir } = parseSortParam(firstParam(rawParams.sort));

  const rawPage = Number.parseInt(firstParam(rawParams.page) ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawSize = Number.parseInt(firstParam(rawParams.size) ?? "10", 10);
  const size: PageSize = PAGE_SIZES.includes(rawSize as PageSize)
    ? (rawSize as PageSize)
    : 10;

  return {
    q,
    level,
    plan,
    country,
    status,
    renewal,
    sortField,
    sortDir,
    page,
    size,
  };
}

export function buildLearnerQueryString(filters: Partial<LearnerFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.level) params.set("level", filters.level);
  if (filters.plan) params.set("plan", filters.plan);
  if (filters.country) params.set("country", filters.country);
  if ("status" in filters) {
    if (filters.status === undefined) {
      params.set("status", "all");
    } else if (filters.status !== "active") {
      params.set("status", filters.status);
    }
  }
  if (filters.renewal) params.set("renewal", filters.renewal);
  if (filters.sortField && filters.sortDir) {
    const sortVal = formatSortParam(filters.sortField, filters.sortDir);
    if (sortVal !== "enrolled_at.desc") params.set("sort", sortVal);
  }
  if (filters.page && filters.page > 1) {
    params.set("page", String(filters.page));
  }
  if (filters.size && filters.size !== 10) {
    params.set("size", String(filters.size));
  }
  const str = params.toString();
  return str ? `?${str}` : "";
}
