import { differenceInCalendarDays, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export const REFERENCE_TIMEZONE = "Europe/Paris";

export type RenewalUrgency = "overdue" | "urgent" | "normal";

export function getTodayIsoInParis(now: Date = new Date()): string {
  return formatInTimeZone(now, REFERENCE_TIMEZONE, "yyyy-MM-dd");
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
