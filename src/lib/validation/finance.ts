import { endOfMonth, formatISO, startOfMonth, subMonths } from "date-fns";
import { z } from "zod";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import {
  FINANCE_OPERATION_FLOWS,
  type FinanceOperationFlow,
} from "@/lib/domain/finance-ops";

export type FinanceTypeFilter =
  | "all"
  | "enrollment"
  | "renewal"
  | "completion"
  | "other_income";

export interface FinanceFilters {
  month?: string; // YYYY-MM or "all"
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  type: FinanceTypeFilter;
  plan?: string;
}

const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function getMonthRange(yearMonth: string): { from: string; to: string } {
  const start = startOfMonth(new Date(`${yearMonth}-01T00:00:00Z`));
  const end = endOfMonth(start);
  return {
    from: formatISO(start, { representation: "date" }),
    to: formatISO(end, { representation: "date" }),
  };
}

export function getPreviousPeriodRange(
  fromIso: string,
  toIso: string,
  month?: string
): { from: string; to: string } {
  if (month && MONTH_RE.test(month)) {
    const prevDate = subMonths(new Date(`${month}-01T00:00:00Z`), 1);
    const prevYm = formatISO(prevDate, { representation: "date" }).slice(0, 7);
    return getMonthRange(prevYm);
  }
  const fromDate = new Date(`${fromIso}T00:00:00Z`);
  const toDate = new Date(`${toIso}T00:00:00Z`);
  const spanMs = Math.max(86400000, toDate.getTime() - fromDate.getTime() + 86400000);
  const prevEnd = new Date(fromDate.getTime() - 86400000);
  const prevStart = new Date(prevEnd.getTime() - spanMs + 86400000);
  return {
    from: formatISO(prevStart, { representation: "date" }),
    to: formatISO(prevEnd, { representation: "date" }),
  };
}

export function parseFinanceFilters(
  rawParams: Record<string, string | string[] | undefined>,
  referenceDate: Date = new Date()
): FinanceFilters {
  const todayIso = getTodayIsoInParis(referenceDate);
  const currentMonth = todayIso.slice(0, 7);
  const currentYear = todayIso.slice(0, 4);

  const rawMonth = firstParam(rawParams.month)?.trim();
  const rawFrom = firstParam(rawParams.from)?.trim();
  const rawTo = firstParam(rawParams.to)?.trim();

  let month: string | undefined;
  let from: string;
  let to: string;

  if (rawFrom && DATE_RE.test(rawFrom) && rawTo && DATE_RE.test(rawTo)) {
    from = rawFrom <= rawTo ? rawFrom : rawTo;
    to = rawFrom <= rawTo ? rawTo : rawFrom;
    month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : undefined;
  } else if (rawMonth === "all") {
    month = "all";
    from = `${currentYear}-01-01`;
    to = `${currentYear}-12-31`;
  } else if (rawMonth && MONTH_RE.test(rawMonth)) {
    month = rawMonth;
    const range = getMonthRange(rawMonth);
    from = range.from;
    to = range.to;
  } else {
    month = currentMonth;
    const range = getMonthRange(currentMonth);
    from = range.from;
    to = range.to;
  }

  const rawType = firstParam(rawParams.type)?.trim().toLowerCase();
  const type: FinanceTypeFilter =
    rawType === "enrollment" ||
    rawType === "renewal" ||
    rawType === "completion" ||
    rawType === "other_income"
      ? rawType
      : "all";

  const rawPlan = firstParam(rawParams.plan)?.trim();
  const plan = rawPlan && rawPlan !== "all" ? rawPlan : undefined;

  return { month, from, to, type, plan };
}

export const FINANCE_OPS_SORT_FIELDS = [
  "entry_date",
  "flow",
  "category",
  "counterparty",
  "amount",
] as const;
export type FinanceOpsSortField = (typeof FINANCE_OPS_SORT_FIELDS)[number];

export interface FinanceOperationFilters {
  year?: string; // YYYY or "all"
  month?: string; // YYYY-MM or "all"
  from: string;
  to: string;
  flow?: FinanceOperationFlow;
  category?: string;
  q: string;
  sortField: FinanceOpsSortField;
  sortDir: "asc" | "desc";
  page: number;
  size: number;
}

const YEAR_RE = /^\d{4}$/;

export function parseFinanceOperationsFilters(
  rawParams: Record<string, string | string[] | undefined>,
  referenceDate: Date = new Date()
): FinanceOperationFilters {
  const todayIso = getTodayIsoInParis(referenceDate);
  const currentMonth = todayIso.slice(0, 7);
  const currentYear = todayIso.slice(0, 4);

  const rawYear = firstParam(rawParams.year)?.trim();
  const rawMonth = firstParam(rawParams.month)?.trim();
  const rawFrom = firstParam(rawParams.from)?.trim();
  const rawTo = firstParam(rawParams.to)?.trim();

  let year: string | undefined;
  let month: string | undefined;
  let from: string;
  let to: string;

  if (rawFrom && DATE_RE.test(rawFrom) && rawTo && DATE_RE.test(rawTo)) {
    from = rawFrom <= rawTo ? rawFrom : rawTo;
    to = rawFrom <= rawTo ? rawTo : rawFrom;
    year = rawYear && YEAR_RE.test(rawYear) ? rawYear : undefined;
    month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : undefined;
  } else if (rawMonth === "all" && rawYear === "all") {
    year = "all";
    month = "all";
    from = "2020-01-01";
    to = "2099-12-31";
  } else if (rawMonth === "all") {
    const targetYear = rawYear && YEAR_RE.test(rawYear) ? rawYear : currentYear;
    year = targetYear;
    month = "all";
    from = `${targetYear}-01-01`;
    to = `${targetYear}-12-31`;
  } else if (rawMonth && MONTH_RE.test(rawMonth)) {
    month = rawMonth;
    year = rawMonth.slice(0, 4);
    const range = getMonthRange(rawMonth);
    from = range.from;
    to = range.to;
  } else if (rawYear && YEAR_RE.test(rawYear)) {
    year = rawYear;
    month = "all";
    from = `${rawYear}-01-01`;
    to = `${rawYear}-12-31`;
  } else {
    month = currentMonth;
    year = currentYear;
    const range = getMonthRange(currentMonth);
    from = range.from;
    to = range.to;
  }

  const rawFlow = firstParam(rawParams.flow)?.trim().toLowerCase();
  const flow: FinanceOperationFlow | undefined =
    rawFlow === "income" || rawFlow === "expense" ? rawFlow : undefined;

  const rawCategory = firstParam(rawParams.category)?.trim();
  const category =
    rawCategory && rawCategory !== "all" ? rawCategory : undefined;

  const q = (firstParam(rawParams.q) ?? "").trim().slice(0, 120);

  const rawSort = firstParam(rawParams.sort)?.trim();
  let sortField: FinanceOpsSortField = "entry_date";
  let sortDir: "asc" | "desc" = "desc";
  if (rawSort) {
    const [field, dir] = rawSort.split(".");
    if ((FINANCE_OPS_SORT_FIELDS as readonly string[]).includes(field)) {
      sortField = field as FinanceOpsSortField;
      sortDir = dir === "asc" ? "asc" : "desc";
    }
  }

  const parsedPage = Number.parseInt(firstParam(rawParams.page) ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedSize = Number.parseInt(firstParam(rawParams.size) ?? "10", 10);
  const size = [10, 25, 50].includes(parsedSize) ? parsedSize : 10;

  return {
    year,
    month,
    from,
    to,
    flow,
    category,
    q,
    sortField,
    sortDir,
    page,
    size,
  };
}

export function buildFinanceOperationsQueryString(
  filters: Partial<FinanceOperationFilters>
): string {
  const params = new URLSearchParams();
  if (filters.year) params.set("year", filters.year);
  if (filters.month) params.set("month", filters.month);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.flow) params.set("flow", filters.flow);
  if (filters.category) params.set("category", filters.category);
  if (filters.q) params.set("q", filters.q);
  if (filters.sortField) {
    params.set("sort", `${filters.sortField}.${filters.sortDir ?? "desc"}`);
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.size && filters.size !== 10) params.set("size", String(filters.size));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const FINANCE_OPERATIONS_TABS = ["ledger", "payroll"] as const;
export type FinanceOperationsTab = (typeof FINANCE_OPERATIONS_TABS)[number];

export function parseFinanceOperationsTab(
  rawParams: Record<string, string | string[] | undefined>
): FinanceOperationsTab {
  const raw = firstParam(rawParams.tab)?.trim().toLowerCase();
  return raw === "payroll" ? "payroll" : "ledger";
}

export function parsePayrollTeacherId(
  rawParams: Record<string, string | string[] | undefined>
): string | undefined {
  const raw = firstParam(rawParams.teacherId)?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

export const financeOperationFormSchema = z
  .object({
    flow: z.enum(FINANCE_OPERATION_FLOWS),
    category: z
      .string()
      .trim()
      .min(1, "Please select or enter a category.")
      .max(80, "Category must be at most 80 characters."),
    amountFcfa: z.coerce
      .number()
      .int("Amount must be a whole number in FCFA.")
      .min(1, "Amount must be at least 1 FCFA.")
      .max(500000000, "Amount exceeds maximum allowed."),
    entryDate: z
      .string()
      .regex(DATE_RE, "Date must use YYYY-MM-DD format."),
    counterparty: z.string().trim().max(120).optional().default(""),
    paymentMethod: z.string().trim().max(40).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
    teacherId: z.string().trim().max(64).nullable().optional(),
    payoutPeriod: z.string().trim().max(40).optional().default(""),
    basePayoutFcfa: z.coerce
      .number()
      .int("Base payout must be a whole number in FCFA.")
      .min(0, "Base payout cannot be negative.")
      .max(500000000, "Base payout exceeds maximum allowed.")
      .nullable()
      .optional(),
    transactionFeesFcfa: z.coerce
      .number()
      .int("Transaction fees must be a whole number in FCFA.")
      .min(0, "Transaction fees cannot be negative.")
      .max(500000000, "Transaction fees exceed maximum allowed.")
      .optional()
      .default(0),
  })
  .superRefine((data, ctx) => {
    if (
      data.basePayoutFcfa != null &&
      data.amountFcfa < data.basePayoutFcfa
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountFcfa"],
        message: "Total paid out cannot be less than Base payout.",
      });
    }
  });

export type FinanceOperationFormValues = z.infer<
  typeof financeOperationFormSchema
>;

const PAYROLL_TASK_TYPE_ENUM = z.enum([
  "call",
  "live_session",
  "workout",
  "weekend_activity",
  "unit_test",
]);

export const saveTeacherRatesSchema = z.object({
  teacherId: z.string().trim().min(1, "Please select a teacher."),
  rates: z.array(
    z.object({
      taskType: PAYROLL_TASK_TYPE_ENUM,
      rateFcfa: z.coerce
        .number()
        .int("Rate must be a whole number in FCFA.")
        .min(0, "Rate cannot be negative.")
        .max(50000000, "Rate exceeds maximum allowed."),
    })
  ),
});

export type SaveTeacherRatesFormValues = z.infer<typeof saveTeacherRatesSchema>;

export const recordTeacherPayoutSchema = z
  .object({
    teacherId: z.string().trim().min(1, "Please select a teacher."),
    teacherName: z.string().trim().min(1, "Teacher name is required.").max(120),
    payoutPeriod: z.string().trim().min(1, "Payout period is required.").max(40),
    entryDate: z
      .string()
      .regex(DATE_RE, "Payment date must use YYYY-MM-DD format."),
    basePayoutFcfa: z.coerce
      .number()
      .int("Base payout must be a whole number in FCFA.")
      .min(0, "Base payout cannot be negative.")
      .max(500000000, "Base payout exceeds maximum allowed."),
    totalPaidOutFcfa: z.coerce
      .number()
      .int("Total paid out must be a whole number in FCFA.")
      .min(1, "Total paid out must be at least 1 FCFA.")
      .max(500000000, "Total paid out exceeds maximum allowed."),
    payoutStatus: z.enum(["pending", "paid"]).optional().default("paid"),
    paymentMethod: z.string().trim().max(40).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
    rates: z
      .array(
        z.object({
          taskType: PAYROLL_TASK_TYPE_ENUM,
          rateFcfa: z.coerce
            .number()
            .int()
            .min(0)
            .max(50000000),
        })
      )
      .optional()
      .default([]),
  })
  .superRefine((data, ctx) => {
    if (data.totalPaidOutFcfa < data.basePayoutFcfa) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["totalPaidOutFcfa"],
        message: "Total paid out cannot be less than Base payout.",
      });
    }
  });

export type RecordTeacherPayoutFormValues = z.infer<
  typeof recordTeacherPayoutSchema
>;

export const markTeacherPayoutPaidSchema = z
  .object({
    id: z.string().trim().min(1, "Payout ID is required."),
    entryDate: z
      .string()
      .regex(DATE_RE, "Payment date must use YYYY-MM-DD format."),
    basePayoutFcfa: z.coerce
      .number()
      .int("Base payout must be a whole number in FCFA.")
      .min(0, "Base payout cannot be negative.")
      .max(500000000, "Base payout exceeds maximum allowed."),
    totalPaidOutFcfa: z.coerce
      .number()
      .int("Total paid out must be a whole number in FCFA.")
      .min(1, "Total paid out must be at least 1 FCFA.")
      .max(500000000, "Total paid out exceeds maximum allowed."),
    paymentMethod: z.string().trim().max(40).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.totalPaidOutFcfa < data.basePayoutFcfa) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["totalPaidOutFcfa"],
        message: "Total paid out cannot be less than Base payout.",
      });
    }
  });

export type MarkTeacherPayoutPaidFormValues = z.infer<
  typeof markTeacherPayoutPaidSchema
>;
