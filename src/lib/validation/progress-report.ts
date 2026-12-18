import { formatISO, subDays } from "date-fns";
import { getTodayIsoInParis } from "@/lib/domain/renewal";

export const PROGRESS_REPORT_PRESETS = [
  "30d",
  "90d",
  "180d",
  "all",
  "custom",
] as const;

export type ProgressReportPreset = (typeof PROGRESS_REPORT_PRESETS)[number];

export interface ProgressReportFilters {
  preset: ProgressReportPreset;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  thirtyDaysFrom: string; // YYYY-MM-DD (always today - 29 days)
  thirtyDaysTo: string; // YYYY-MM-DD (always today in Europe/Paris)
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function firstParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function shiftIsoDays(baseIso: string, deltaDays: number): string {
  const d = subDays(new Date(`${baseIso}T00:00:00Z`), -deltaDays);
  return formatISO(d, { representation: "date" });
}

export function parseProgressReportFilters(
  rawParams: Record<string, string | string[] | undefined>,
  referenceDate: Date = new Date()
): ProgressReportFilters {
  const todayIso = getTodayIsoInParis(referenceDate);
  const thirtyDaysFrom = shiftIsoDays(todayIso, -29);
  const thirtyDaysTo = todayIso;

  const rawPreset = firstParam(rawParams.preset)?.trim().toLowerCase();
  const rawFrom = firstParam(rawParams.from)?.trim();
  const rawTo = firstParam(rawParams.to)?.trim();

  if (
    (rawPreset === "custom" || (!rawPreset && rawFrom && rawTo)) &&
    rawFrom &&
    DATE_RE.test(rawFrom) &&
    rawTo &&
    DATE_RE.test(rawTo)
  ) {
    const from = rawFrom <= rawTo ? rawFrom : rawTo;
    const to = rawFrom <= rawTo ? rawTo : rawFrom;
    return {
      preset: "custom",
      from,
      to,
      thirtyDaysFrom,
      thirtyDaysTo,
    };
  }

  if (rawPreset === "90d") {
    return {
      preset: "90d",
      from: shiftIsoDays(todayIso, -89),
      to: todayIso,
      thirtyDaysFrom,
      thirtyDaysTo,
    };
  }

  if (rawPreset === "180d") {
    return {
      preset: "180d",
      from: shiftIsoDays(todayIso, -179),
      to: todayIso,
      thirtyDaysFrom,
      thirtyDaysTo,
    };
  }

  if (rawPreset === "all") {
    return {
      preset: "all",
      from: "2020-01-01",
      to: todayIso,
      thirtyDaysFrom,
      thirtyDaysTo,
    };
  }

  return {
    preset: "30d",
    from: thirtyDaysFrom,
    to: todayIso,
    thirtyDaysFrom,
    thirtyDaysTo,
  };
}
