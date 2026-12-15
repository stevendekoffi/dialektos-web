import { endOfMonth, formatISO, startOfMonth } from "date-fns";
import { z } from "zod";
import { CEFR_LEVELS, type CefrLevel } from "@/lib/domain/cefr";
import {
  ACTION_TASK_TYPES,
  CALL_SUBTYPES,
  getCallScaleForLevel,
  type ActionTaskType,
  type CallSubtype,
} from "@/lib/domain/operations";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { PAGE_SIZES, type PageSize, type SortDirection } from "@/lib/validation/filters";

export const OPERATION_SORT_FIELDS = [
  "action_date",
  "task_type",
  "teacher",
  "participant",
  "cefr_level",
  "score",
] as const;

export type OperationSortField = (typeof OPERATION_SORT_FIELDS)[number];

export interface OperationFilters {
  year?: string; // YYYY or "all"
  month?: string; // YYYY-MM or "all"
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  q: string;
  teacherId?: string;
  learnerId?: string;
  taskType?: ActionTaskType;
  callSubtype?: CallSubtype;
  level?: CefrLevel;
  sortField: OperationSortField;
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

export function parseOperationSortParam(raw?: string): {
  sortField: OperationSortField;
  sortDir: SortDirection;
} {
  if (!raw) return { sortField: "action_date", sortDir: "desc" };
  const [field, dir] = raw.split(".");
  const validField = OPERATION_SORT_FIELDS.includes(field as OperationSortField)
    ? (field as OperationSortField)
    : "action_date";
  const validDir: SortDirection = dir === "asc" ? "asc" : "desc";
  return { sortField: validField, sortDir: validDir };
}

export function formatOperationSortParam(
  field: OperationSortField,
  dir: SortDirection
): string {
  return `${field}.${dir}`;
}

export function parseOperationFilters(
  rawParams: Record<string, string | string[] | undefined>,
  referenceDate: Date = new Date()
): OperationFilters {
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

  const q = (firstParam(rawParams.q) ?? "").trim().slice(0, 120);

  const rawTeacher = firstParam(rawParams.teacher)?.trim();
  const teacherId =
    rawTeacher && rawTeacher !== "all" ? rawTeacher : undefined;

  const rawLearner = firstParam(rawParams.learner)?.trim();
  const learnerId =
    rawLearner && rawLearner !== "all" ? rawLearner : undefined;

  const rawTask = firstParam(rawParams.task)?.trim().toLowerCase();
  const parsedTask = z.enum(ACTION_TASK_TYPES).safeParse(rawTask);
  const taskType = parsedTask.success ? parsedTask.data : undefined;

  const rawSubtype = firstParam(rawParams.subtype)?.trim().toLowerCase();
  const parsedSubtype = z.enum(CALL_SUBTYPES).safeParse(rawSubtype);
  const callSubtype =
    (!taskType || taskType === "call") && parsedSubtype.success
      ? parsedSubtype.data
      : undefined;

  const rawLevel = firstParam(rawParams.level)?.trim();
  const parsedLevel = z.enum(CEFR_LEVELS).safeParse(rawLevel);
  const level = parsedLevel.success ? parsedLevel.data : undefined;

  const { sortField, sortDir } = parseOperationSortParam(
    firstParam(rawParams.sort)
  );

  const rawPage = Number.parseInt(firstParam(rawParams.page) ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawSize = Number.parseInt(firstParam(rawParams.size) ?? "25", 10);
  const size: PageSize = PAGE_SIZES.includes(rawSize as PageSize)
    ? (rawSize as PageSize)
    : 25;

  return {
    year,
    month,
    from,
    to,
    q,
    teacherId,
    learnerId,
    taskType,
    callSubtype,
    level,
    sortField,
    sortDir,
    page,
    size,
  };
}

export function buildOperationQueryString(
  filters: Partial<OperationFilters>
): string {
  const params = new URLSearchParams();
  if (filters.year) params.set("year", filters.year);
  if (filters.month) params.set("month", filters.month);
  if (filters.from && !filters.month) params.set("from", filters.from);
  if (filters.to && !filters.month) params.set("to", filters.to);
  if (filters.q) params.set("q", filters.q);
  if (filters.teacherId) params.set("teacher", filters.teacherId);
  if (filters.learnerId) params.set("learner", filters.learnerId);
  if (filters.taskType) params.set("task", filters.taskType);
  if (filters.callSubtype) params.set("subtype", filters.callSubtype);
  if (filters.level) params.set("level", filters.level);
  if (filters.sortField && filters.sortDir) {
    params.set("sort", formatOperationSortParam(filters.sortField, filters.sortDir));
  }
  const str = params.toString();
  return str ? `?${str}` : "";
}

const optionalScoreField = (max: number, label: string) =>
  z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return null;
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    },
    z
      .number({ error: `${label} must be a valid number.` })
      .min(0, `${label} cannot be negative.`)
      .max(max, `${label} cannot exceed ${max}.`)
      .nullable()
      .optional()
  );

export const actionReportFormSchema = z
  .object({
    actionDate: z
      .string()
      .regex(DATE_RE, "Action date must use YYYY-MM-DD format."),
    taskType: z.enum(ACTION_TASK_TYPES, {
      error: "Please select an action type.",
    }),
    callSubtype: z.enum(CALL_SUBTYPES).optional().nullable(),
    teacherId: z.string().trim().optional().nullable(),
    learnerId: z.string().trim().optional().nullable(),
    participantLabel: z
      .string()
      .trim()
      .max(120, "Class / Group label must be at most 120 characters.")
      .optional()
      .default(""),
    cefrLevel: z.enum(CEFR_LEVELS).optional().nullable(),
    topicComment: z.string().trim().max(500).optional().default(""),
    grammarScore: optionalScoreField(5, "Grammar & Accuracy"),
    lexicalScore: optionalScoreField(5, "Lexical Resource"),
    pronunciationScore: optionalScoreField(5, "Pronunciation"),
    fluencyScore: optionalScoreField(5, "Fluency & Flow"),
    dictationScore: optionalScoreField(10, "Dictation"),
    readingPronunciationScore: optionalScoreField(10, "Reading & Pronunciation"),
    unitTestScore: optionalScoreField(50, "Unit Test score"),
  })
  .superRefine((data, ctx) => {
    if (data.taskType === "call") {
      if (!data.callSubtype) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["callSubtype"],
          message: "Please choose Conversation or Dictation for a call.",
        });
      }
      if (!data.cefrLevel) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cefrLevel"],
          message: "Please select the learner's CEFR level (/10 vs /20 scale).",
        });
      } else if (data.callSubtype === "dictation") {
        const dictFields = [
          { key: "dictationScore", label: "Dictation", val: data.dictationScore },
          {
            key: "readingPronunciationScore",
            label: "Reading & Pronunciation",
            val: data.readingPronunciationScore,
          },
        ] as const;

        for (const f of dictFields) {
          if (f.val !== null && f.val !== undefined && f.val > 10) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [f.key],
              message: `${f.label} cannot exceed 10.`,
            });
          }
        }

        const dictSum =
          (data.dictationScore ?? 0) + (data.readingPronunciationScore ?? 0);
        if (dictSum > 10) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dictationScore"],
            message:
              "Total score (Dictation + Reading & Pronunciation) must be at most 10.",
          });
        }
      } else {
        const { maxPerCriterion } = getCallScaleForLevel(data.cefrLevel);
        const fields = [
          { key: "grammarScore", label: "Grammar & Accuracy", val: data.grammarScore },
          { key: "lexicalScore", label: "Lexical Resource", val: data.lexicalScore },
          {
            key: "pronunciationScore",
            label: "Pronunciation",
            val: data.pronunciationScore,
          },
          { key: "fluencyScore", label: "Fluency & Flow", val: data.fluencyScore },
        ] as const;

        for (const f of fields) {
          if (f.val !== null && f.val !== undefined && f.val > maxPerCriterion) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [f.key],
              message: `${f.label} max is ${maxPerCriterion} for ${data.cefrLevel} (scale /${maxPerCriterion * 4}).`,
            });
          }
        }
      }
    }
  });

export type ActionReportFormValues = z.infer<typeof actionReportFormSchema>;
