import { z } from "zod";
import { CEFR_LEVELS, type CefrLevel } from "@/lib/domain/cefr";
import { PAYMENT_METHODS } from "@/lib/domain/payment-methods";

export const TEACHER_STATUSES = ["active", "churn"] as const;
export type TeacherStatus = (typeof TEACHER_STATUSES)[number];

export const TEACHER_STATUS_LABELS: Record<TeacherStatus, string> = {
  active: "Active",
  churn: "Churn",
};

export const TEACHER_SORT_FIELDS = ["name", "email", "phone", "status"] as const;
export type TeacherSortField = (typeof TEACHER_SORT_FIELDS)[number];

export interface TeacherFilters {
  q: string;
  level?: CefrLevel;
  status?: TeacherStatus;
  sortField: TeacherSortField;
  sortDir: "asc" | "desc";
  page: number;
  size: 10 | 25 | 50;
}

const paymentMethodEntrySchema = z.object({
  method: z.enum(PAYMENT_METHODS),
  phoneNumber: z
    .string()
    .trim()
    .min(4, "Please enter the phone number for this payment method.")
    .max(40),
});

export const teacherFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(255)
    .transform((val) => val.toLowerCase()),
  phoneCountryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Select a valid country calling code."),
  phoneNumber: z
    .string()
    .trim()
    .min(4, "Please enter a valid phone number.")
    .max(30),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Please select a valid country."),
  classesTaught: z
    .array(z.enum(CEFR_LEVELS))
    .min(1, "Select at least one CEFR class taught."),
  paymentMethods: z
    .array(paymentMethodEntrySchema)
    .min(1, "Add at least one payment method with its phone number."),
  status: z.enum(TEACHER_STATUSES),
});

export type TeacherFormValues = z.infer<typeof teacherFormSchema>;

export const teacherClassesUpdateSchema = z.object({
  classesTaught: z
    .array(z.enum(CEFR_LEVELS))
    .min(1, "Select at least one CEFR class taught."),
});

export type TeacherClassesUpdateValues = z.infer<
  typeof teacherClassesUpdateSchema
>;

export const teacherPaymentMethodsUpdateSchema = z.object({
  paymentMethods: z
    .array(paymentMethodEntrySchema)
    .min(1, "Add at least one payment method with its phone number."),
});

export type TeacherPaymentMethodsUpdateValues = z.infer<
  typeof teacherPaymentMethodsUpdateSchema
>;

export const teacherProfileUpdateSchema = z.object({
  classesTaught: z
    .array(z.enum(CEFR_LEVELS))
    .min(1, "Select at least one CEFR class taught."),
  paymentMethods: z
    .array(paymentMethodEntrySchema)
    .min(1, "Add at least one payment method with its phone number."),
});

export type TeacherProfileUpdateValues = z.infer<
  typeof teacherProfileUpdateSchema
>;

export const teacherStatusUpdateSchema = z.object({
  id: z.string().min(1),
  status: z.enum(TEACHER_STATUSES),
});

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseTeacherFilters(
  rawParams: Record<string, string | string[] | undefined>
): TeacherFilters {
  const q = (firstParam(rawParams.q) ?? "").trim().slice(0, 120);
  const rawLevel = firstParam(rawParams.level);
  const parsedLevel = z.enum(CEFR_LEVELS).safeParse(rawLevel);
  const level = parsedLevel.success ? parsedLevel.data : undefined;

  const rawStatus = firstParam(rawParams.status)?.trim().toLowerCase();
  let status: TeacherStatus | undefined;
  if (rawStatus === undefined) {
    status = "active";
  } else if (rawStatus === "all") {
    status = undefined;
  } else {
    const parsed = z.enum(TEACHER_STATUSES).safeParse(rawStatus);
    status = parsed.success ? parsed.data : "active";
  }

  const rawSort = firstParam(rawParams.sort);
  let sortField: TeacherSortField = "name";
  let sortDir: "asc" | "desc" = "asc";
  if (rawSort) {
    const [f, d] = rawSort.split(".");
    if (TEACHER_SORT_FIELDS.includes(f as TeacherSortField)) {
      sortField = f as TeacherSortField;
    }
    if (d === "desc") sortDir = "desc";
  }

  const rawPage = Number.parseInt(firstParam(rawParams.page) ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawSize = Number.parseInt(firstParam(rawParams.size) ?? "10", 10);
  const size = [10, 25, 50].includes(rawSize) ? (rawSize as 10 | 25 | 50) : 10;

  return { q, level, status, sortField, sortDir, page, size };
}
