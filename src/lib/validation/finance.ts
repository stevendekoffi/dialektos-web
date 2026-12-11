import { endOfMonth, formatISO, startOfMonth, subMonths } from "date-fns";
import { getTodayIsoInParis } from "@/lib/domain/renewal";

export type FinanceTypeFilter = "all" | "enrollment" | "renewal" | "completion";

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
    rawType === "completion"
      ? rawType
      : "all";

  const rawPlan = firstParam(rawParams.plan)?.trim();
  const plan = rawPlan && rawPlan !== "all" ? rawPlan : undefined;

  return { month, from, to, type, plan };
}
