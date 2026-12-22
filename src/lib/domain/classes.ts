export const CLASS_TIME_PERIODS = [
  "daytime",
  "afternoon",
  "early_evening",
  "late_evening",
] as const;

export type ClassTimePeriod = (typeof CLASS_TIME_PERIODS)[number];

export const CLASS_TIME_PERIOD_LABELS: Record<ClassTimePeriod, string> = {
  daytime: "Daytime",
  afternoon: "Afternoon",
  early_evening: "Early Evening",
  late_evening: "Late Evening",
};

export const WEEKDAYS = [
  { value: 1, label: "Monday", shortLabel: "Mon" },
  { value: 2, label: "Tuesday", shortLabel: "Tue" },
  { value: 3, label: "Wednesday", shortLabel: "Wed" },
  { value: 4, label: "Thursday", shortLabel: "Thu" },
  { value: 5, label: "Friday", shortLabel: "Fri" },
  { value: 6, label: "Saturday", shortLabel: "Sat" },
  { value: 7, label: "Sunday", shortLabel: "Sun" },
] as const;

export type WeekdayNumber = (typeof WEEKDAYS)[number]["value"];

export function getWeekdayLabel(day: number): string {
  return WEEKDAYS.find((d) => d.value === day)?.label ?? `Day ${day}`;
}

export function getWeekdayShortLabel(day: number): string {
  return WEEKDAYS.find((d) => d.value === day)?.shortLabel ?? `D${day}`;
}

/**
 * Parses either "HH:mm" (24h) or "h:mm AM/PM" (12h) into canonical "HH:mm".
 * Returns "" if empty or unparseable cleanly as a clock time.
 */
export function normalizeSessionTimeTo24h(
  raw: string | null | undefined
): string {
  const value = (raw ?? "").trim();
  if (!value) return "";

  const amPmMatch = value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hour = Number.parseInt(amPmMatch[1], 10);
    const minute = Number.parseInt(amPmMatch[2], 10);
    const meridiem = amPmMatch[3].toUpperCase();
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return "";
    if (meridiem === "AM") {
      if (hour === 12) hour = 0;
    } else if (hour !== 12) {
      hour += 12;
    }
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }

  const h24Match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const hour = Number.parseInt(h24Match[1], 10);
    const minute = Number.parseInt(h24Match[2], 10);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }

  return "";
}

/**
 * Formats canonical "HH:mm" (or legacy time text) in 12-hour AM / PM display format,
 * e.g. "09:00" -> "9:00 AM", "18:30" -> "6:30 PM".
 */
export function formatTimeAmPm(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  const canonical = normalizeSessionTimeTo24h(value);
  if (!canonical) return value;

  const [hourStr, minuteStr] = canonical.split(":");
  const hour24 = Number.parseInt(hourStr, 10);
  const meridiem = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minuteStr} ${meridiem}`;
}

/**
 * Automatically derives the Dialektos time period bucket from a clock time.
 * - Before 12:00 PM -> Daytime
 * - 12:00 PM - 4:59 PM -> Afternoon
 * - 5:00 PM - 7:29 PM -> Early Evening
 * - 7:30 PM onwards -> Late Evening
 */
export function deriveTimePeriodFromTime(
  raw: string | null | undefined
): ClassTimePeriod | null {
  const canonical = normalizeSessionTimeTo24h(raw);
  if (!canonical) return null;

  const [hourStr, minuteStr] = canonical.split(":");
  const totalMinutes =
    Number.parseInt(hourStr, 10) * 60 + Number.parseInt(minuteStr, 10);

  if (totalMinutes < 12 * 60) return "daytime";
  if (totalMinutes < 17 * 60) return "afternoon";
  if (totalMinutes < 19 * 60 + 30) return "early_evening";
  return "late_evening";
}

export function formatClassTimeSlot(
  period: ClassTimePeriod | null | undefined,
  sessionTime: string | null | undefined
): string {
  const timeDisplay = formatTimeAmPm(sessionTime);
  const resolvedPeriod = period ?? deriveTimePeriodFromTime(sessionTime);
  const periodLabel = resolvedPeriod
    ? CLASS_TIME_PERIOD_LABELS[resolvedPeriod]
    : "";
  if (periodLabel && timeDisplay) return `${periodLabel} · ${timeDisplay}`;
  if (timeDisplay) return timeDisplay;
  if (periodLabel) return periodLabel;
  return "Unscheduled";
}
