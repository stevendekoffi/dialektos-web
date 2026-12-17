import { addDays, differenceInCalendarDays, formatISO, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export const REFERENCE_TIMEZONE = "Europe/Paris";

export type RenewalUrgency = "overdue" | "urgent" | "normal";

export function getTodayIsoInParis(now: Date = new Date()): string {
  return formatInTimeZone(now, REFERENCE_TIMEZONE, "yyyy-MM-dd");
}

/**
 * Adds a whole number of calendar days to an ISO YYYY-MM-DD date without timezone drift.
 */
export function addDaysToIso(isoDate: string, days: number): string {
  const clean = isoDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  return formatISO(addDays(new Date(`${clean}T00:00:00Z`), days), {
    representation: "date",
  });
}

export const DEFAULT_INSTALLMENT_DELAY_DAYS = 30;

/**
 * Computes default delay (in days) before the 2nd installment due date (always 30 days).
 */
export function getDefaultInstallmentDelayDays(
  _billingPeriodDays?: number
): number {
  void _billingPeriodDays;
  return DEFAULT_INSTALLMENT_DELAY_DAYS;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatParts(year: string, month: string, day: string): string | null {
  const monthIdx = Number(month) - 1;
  const label = SHORT_MONTHS[monthIdx];
  if (!label) return null;
  return `${label} ${day}, ${year}`;
}

/**
 * Formats an ISO date ("YYYY-MM-DD") or timestamp as "MMM DD, YYYY" (e.g. "Dec 05, 2026").
 */
export function formatAppDate(value: string | null | undefined): string {
  if (!value) return "—";
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const [, year, month, day] = match;
  return formatParts(year, month, day) ?? value;
}

/**
 * Converts any embedded YYYY-MM-DD dates in log/event strings into "MMM DD, YYYY".
 */
export function formatDatesInText(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(
    /\b(\d{4})-(\d{2})-(\d{2})\b/g,
    (full, year: string, month: string, day: string) =>
      formatParts(year, month, day) ?? full
  );
}

export function getDaysLeft(
  renewalDateIso: string,
  referenceDate: Date = new Date()
): number {
  const renewalDay = parseISO(renewalDateIso.slice(0, 10));
  const todayInParis = parseISO(getTodayIsoInParis(referenceDate));
  return differenceInCalendarDays(renewalDay, todayInParis);
}

export function getRenewalUrgency(daysLeft: number): RenewalUrgency {
  if (daysLeft < 0) return "overdue";
  if (daysLeft <= 7) return "urgent";
  return "normal";
}

export function formatRenewalLabel(daysLeft: number): string {
  if (daysLeft < 0) {
    return `Expired ${daysLeft} ${daysLeft === -1 ? "day" : "days"}`;
  }
  if (daysLeft === 1) {
    return "1 day left";
  }
  return `${daysLeft} days left`;
}

export function formatPauseCountdownLabel(pauseDaysLeft: number): string {
  if (pauseDaysLeft < 0) {
    return `Return due ${pauseDaysLeft} ${pauseDaysLeft === -1 ? "day" : "days"}`;
  }
  if (pauseDaysLeft === 0) {
    return "Return due today";
  }
  if (pauseDaysLeft === 1) {
    return "Paused · 1 day left";
  }
  return `Paused · ${pauseDaysLeft} days left`;
}
