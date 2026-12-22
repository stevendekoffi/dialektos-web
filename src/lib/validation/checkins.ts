import { z } from "zod";
import { CHECKIN_MILESTONES } from "@/lib/domain/checkins";

const milestoneDaySchema = z.coerce
  .number()
  .int()
  .refine(
    (v): v is (typeof CHECKIN_MILESTONES)[number] =>
      (CHECKIN_MILESTONES as readonly number[]).includes(v),
    "Invalid check-in milestone day."
  );

export const markCheckinSchema = z.object({
  learnerId: z.string().trim().min(1, "Learner is required."),
  subscriptionId: z.string().trim().min(1, "Subscription cycle is required."),
  milestoneDay: milestoneDaySchema,
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must be YYYY-MM-DD."),
  checkedInDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Check-in date must be YYYY-MM-DD.")
    .optional(),
  note: z
    .string()
    .trim()
    .max(500, "Note must be at most 500 characters.")
    .optional()
    .default(""),
});

export const bulkMarkCheckinsSchema = z.object({
  items: z
    .array(
      z.object({
        learnerId: z.string().trim().min(1, "Learner is required."),
        subscriptionId: z
          .string()
          .trim()
          .min(1, "Subscription cycle is required."),
        milestoneDay: milestoneDaySchema,
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must be YYYY-MM-DD."),
      })
    )
    .min(1, "Select at least one learner.")
    .max(200, "Cannot mark more than 200 check-ins at once."),
  checkedInDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Check-in date must be YYYY-MM-DD.")
    .optional(),
  note: z
    .string()
    .trim()
    .max(500, "Note must be at most 500 characters.")
    .optional()
    .default(""),
});

export type MarkCheckinValues = z.infer<typeof markCheckinSchema>;
export type BulkMarkCheckinsValues = z.infer<typeof bulkMarkCheckinsSchema>;
