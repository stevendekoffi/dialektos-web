import { z } from "zod";

export const planFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Plan name must be at least 2 characters.")
    .max(80, "Plan name must be at most 80 characters."),
  description: z
    .string()
    .trim()
    .max(400, "Description must be at most 400 characters.")
    .optional()
    .default(""),
  priceAmount: z.coerce
    .number()
    .int("Price must be a whole number in FCFA.")
    .min(0, "Price cannot be negative.")
    .max(50000000, "Price is too large."),
  billingPeriodDays: z.coerce
    .number()
    .int("Duration must be a whole number of days.")
    .min(1, "Duration must be at least 1 day.")
    .max(730, "Duration cannot exceed 730 days."),
  sessionsPerMonth: z.coerce
    .number()
    .int("Calls per month must be a whole number.")
    .min(1, "Must include at least 1 call per month.")
    .max(100, "Cannot exceed 100 calls per month."),
  isActive: z.boolean().default(true),
});

export type PlanFormValues = z.infer<typeof planFormSchema>;
