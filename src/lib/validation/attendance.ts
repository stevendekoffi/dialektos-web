import { endOfMonth, formatISO, startOfMonth } from "date-fns";
import { z } from "zod";
import { CEFR_LEVELS, type CefrLevel } from "@/lib/domain/cefr";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import type { PageSize, SortDirection } from "@/lib/validation/filters";

export const ATTENDANCE_STATUSES = ["present", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  excused: "Excused",
};

export const ATTENDANCE_SORT_FIELDS = [
  "session_date",
  "cefr_level",
  "class_label",
  "teacher",
] as const;

export type AttendanceSortField = (typeof ATTENDANCE_SORT_FIELDS)[number];

export interface AttendanceFilters {
  year?: string;
  month?: string;
  from: string;
  to: string;
  q: string;
  level?: CefrLevel;
  teacherId?: string;
  sortField: AttendanceSortField;
  sortDir: SortDirection;
  page: number;
  size: PageSize;
}

const YEAR_RE = /^\d{4}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function firstParam(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getMonthRange(yearMonth: string): { from: string; to: string } {
  const start = startOfMonth(new Date(`${yearMonth}-01T00:00:00Z`));
  const end = endOfMonth(start);
  return {
    from: formatISO(start, { representation: "date" }),
    to: formatISO(end, { representation: "date" }),
  };
}

export function parseAttendanceFilters(
  rawParams: Record<string, string | string[] | undefined>,
  referenceDate: Date = new Date()
): AttendanceFilters {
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
    year =
      rawYear === "all" || (rawYear && YEAR_RE.test(rawYear))
        ? rawYear
        : from.slice(0, 4) === to.slice(0, 4)
          ? from.slice(0, 4)
          : undefined;
    month = rawMonth && MONTH_RE.test(rawMonth) ? rawMonth : undefined;
  } else if (rawMonth && MONTH_RE.test(rawMonth)) {
    month = rawMonth;
    year = rawMonth.slice(0, 4);
    const range = getMonthRange(rawMonth);
    from = range.from;
    to = range.to;
  } else if (rawYear === "all") {
    year = "all";
    month = "all";
    from = "2020-01-01";
    to = "2099-12-31";
  } else if (rawYear && YEAR_RE.test(rawYear)) {
    year = rawYear;
    month = "all";
    from = `${rawYear}-01-01`;
    to = `${rawYear}-12-31`;
  } else if (rawMonth === "all") {
    year = currentYear;
    month = "all";
    from = `${currentYear}-01-01`;
    to = `${currentYear}-12-31`;
  } else {
    year = currentYear;
    month = currentMonth;
    const range = getMonthRange(currentMonth);
    from = range.from;
    to = range.to;
  }

  const rawLevel = firstParam(rawParams.level)?.trim().toUpperCase();
  const level: CefrLevel | undefined =
    rawLevel && (CEFR_LEVELS as readonly string[]).includes(rawLevel)
      ? (rawLevel as CefrLevel)
      : undefined;

  const rawTeacher = firstParam(rawParams.teacher)?.trim();
  const teacherId =
    rawTeacher && rawTeacher !== "all" ? rawTeacher : undefined;

  const q = (firstParam(rawParams.q) ?? "").trim().slice(0, 120);

  const rawSort = firstParam(rawParams.sort)?.trim();
  let sortField: AttendanceSortField = "session_date";
  let sortDir: SortDirection = "desc";
  if (rawSort) {
    const [field, dir] = rawSort.split(".");
    if ((ATTENDANCE_SORT_FIELDS as readonly string[]).includes(field)) {
      sortField = field as AttendanceSortField;
      sortDir = dir === "asc" ? "asc" : "desc";
    }
  }

  const parsedPage = Number.parseInt(firstParam(rawParams.page) ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedSize = Number.parseInt(firstParam(rawParams.size) ?? "10", 10);
  const size: PageSize = parsedSize === 25 || parsedSize === 50 ? parsedSize : 10;

  return {
    year,
    month,
    from,
    to,
    q,
    level,
    teacherId,
    sortField,
    sortDir,
    page,
    size,
  };
}

export const attendanceEntryInputSchema = z.object({
  learnerId: z.string().trim().min(1, "Learner ID is required."),
  status: z.enum(ATTENDANCE_STATUSES, {
    error: "Please mark each learner as Present, Absent, or Excused.",
  }),
});

export const attendanceFormSchema = z.object({
  sessionDate: z
    .string()
    .regex(DATE_RE, "Session date must use YYYY-MM-DD format."),
  cefrLevel: z.enum(CEFR_LEVELS, {
    error: "Please select the CEFR level for this live session.",
  }),
  classId: z.string().trim().optional().nullable(),
  classLabel: z
    .string()
    .trim()
    .max(80, "Class / Group label must be at most 80 characters.")
    .optional()
    .default(""),
  topic: z
    .string()
    .trim()
    .max(240, "Topic must be at most 240 characters.")
    .optional()
    .default(""),
  teacherId: z.string().trim().optional().nullable(),
  entries: z
    .array(attendanceEntryInputSchema)
    .min(1, "Please include at least one learner in the attendance sheet."),
});

export type AttendanceFormValues = z.infer<typeof attendanceFormSchema>;
