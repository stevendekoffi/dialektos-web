import { z } from "zod";
import { CEFR_LEVELS } from "@/lib/domain/cefr";
import { LEARNER_STATUSES } from "@/lib/domain/status";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const safeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9-]+$/, "Invalid identifier format.");

export const learnerFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be at most 120 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid work email address.")
    .max(255)
    .transform((val) => val.toLowerCase()),
  englishLevel: z.enum(CEFR_LEVELS, {
    error: "Please select a CEFR English level.",
  }),
  planId: safeIdSchema.refine((v) => v.length > 0, {
    message: "Please select a subscription plan.",
  }),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Please select a valid country."),
  status: z.enum(LEARNER_STATUSES, {
    error: "Please select an account status.",
  }),
  companyName: z.string().trim().max(120).optional().default(""),
  teacherId: z.string().optional().nullable(),
  renewalDate: z
    .string()
    .regex(isoDateRegex, "Renewal date must use YYYY-MM-DD format."),
  enrolledAt: z
    .string()
    .regex(isoDateRegex, "Enrollment date must use YYYY-MM-DD format.")
    .optional(),
  paymentMode: z.enum(["full", "installment"]).optional().default("full"),
  paidAmountFcfa: z.coerce
    .number()
    .int("Paid amount must be a whole number in FCFA.")
    .min(0, "Paid amount cannot be negative.")
    .max(50000000, "Paid amount exceeds maximum allowed.")
    .optional(),
  secondPaymentDueDate: z
    .string()
    .regex(isoDateRegex, "Second payment due date must use YYYY-MM-DD format.")
    .optional()
    .nullable(),
  discountType: z.enum(["none", "fixed", "percent"]).optional().default("none"),
  discountValue: z.coerce
    .number()
    .min(0, "Discount cannot be negative.")
    .max(50000000, "Discount exceeds maximum allowed.")
    .optional()
    .default(0),
  notes: z.string().trim().max(2000).optional().default(""),
}).superRefine((data, ctx) => {
  if (data.discountType === "percent" && (data.discountValue ?? 0) > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discountValue"],
      message: "Percentage discount cannot exceed 100%.",
    });
  }
});

export type LearnerFormValues = z.infer<typeof learnerFormSchema>;

export const learnerStatusUpdateSchema = z.object({
  id: safeIdSchema,
  status: z.enum(LEARNER_STATUSES),
});

export const learnerRenewSchema = z
  .object({
    id: safeIdSchema,
    planId: safeIdSchema.optional(),
    englishLevel: z.enum(CEFR_LEVELS).optional(),
    startDate: z
      .string()
      .regex(isoDateRegex, "Payment date must use YYYY-MM-DD format.")
      .optional(),
    days: z.coerce
      .number()
      .int("Duration must be a whole number of days.")
      .min(1, "Duration must be at least 1 day.")
      .max(730, "Duration cannot exceed 730 days."),
    paymentMode: z.enum(["full", "installment"]).optional().default("full"),
    paidAmountFcfa: z.coerce
      .number()
      .int("Paid amount must be a whole number in FCFA.")
      .min(0, "Paid amount cannot be negative.")
      .max(50000000, "Paid amount exceeds maximum allowed.")
      .optional(),
    secondPaymentDueDate: z
      .string()
      .regex(isoDateRegex, "Second payment due date must use YYYY-MM-DD format.")
      .optional()
      .nullable(),
    discountType: z.enum(["none", "fixed", "percent"]).optional().default("none"),
    discountValue: z.coerce
      .number()
      .min(0, "Discount cannot be negative.")
      .max(50000000, "Discount exceeds maximum allowed.")
      .optional()
      .default(0),
    note: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "percent" && (data.discountValue ?? 0) > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%.",
      });
    }
  });

export const subscriptionUpdateSchema = z
  .object({
    subscriptionId: safeIdSchema,
    learnerId: safeIdSchema,
    planId: safeIdSchema.optional(),
    cefrLevel: z.enum(CEFR_LEVELS).optional().nullable(),
    startDate: z
      .string()
      .regex(isoDateRegex, "Payment date must use YYYY-MM-DD format."),
    renewalDate: z
      .string()
      .regex(isoDateRegex, "Renewal date must use YYYY-MM-DD format."),
    paidAmountFcfa: z.coerce
      .number()
      .int("Paid amount must be a whole number in FCFA.")
      .min(0, "Paid amount cannot be negative.")
      .max(50000000, "Paid amount exceeds maximum allowed."),
    remainingAmountFcfa: z.coerce
      .number()
      .int("Remaining balance must be a whole number in FCFA.")
      .min(0, "Remaining balance cannot be negative.")
      .max(50000000, "Remaining balance exceeds maximum allowed.")
      .optional(),
    secondPaymentDueDate: z
      .string()
      .regex(isoDateRegex, "Second payment due date must use YYYY-MM-DD format.")
      .optional()
      .nullable(),
    discountType: z.enum(["none", "fixed", "percent"]).optional().default("none"),
    discountValue: z.coerce
      .number()
      .min(0, "Discount cannot be negative.")
      .max(50000000, "Discount exceeds maximum allowed.")
      .optional()
      .default(0),
    note: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "percent" && (data.discountValue ?? 0) > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%.",
      });
    }
  });

export const recordCompletionSchema = z.object({
  learnerId: safeIdSchema,
  paymentDate: z
    .string()
    .regex(isoDateRegex, "Payment date must use YYYY-MM-DD format.")
    .optional(),
});

export type LearnerRenewValues = z.infer<typeof learnerRenewSchema>;
export type SubscriptionUpdateValues = z.infer<typeof subscriptionUpdateSchema>;
