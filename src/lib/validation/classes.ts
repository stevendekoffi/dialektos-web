import { z } from "zod";
import { CEFR_LEVELS } from "@/lib/domain/cefr";
import { CLASS_TIME_PERIODS } from "@/lib/domain/classes";

export const classScheduleSlotSchema = z.object({
  dayOfWeek: z.coerce
    .number()
    .int()
    .min(1, "Day must be between Monday (1) and Sunday (7).")
    .max(7, "Day must be between Monday (1) and Sunday (7)."),
  teacherId: z.string().trim().optional().nullable(),
  timePeriod: z.enum(CLASS_TIME_PERIODS).optional().nullable(),
  sessionTime: z
    .string()
    .trim()
    .max(30, "Time label must be at most 30 characters.")
    .optional()
    .default(""),
});

export const classFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Class name is required.")
      .max(80, "Class name must be at most 80 characters."),
    isIndividual: z.boolean().default(false),
    individualLearnerId: z.string().trim().optional().nullable(),
    cefrLevel: z.enum(CEFR_LEVELS).optional().nullable(),
    sessionsPerWeek: z.coerce
      .number()
      .int("Live sessions per week must be a whole number.")
      .min(1, "Minimum 1 live session per week.")
      .max(7, "Maximum 7 live sessions per week."),
    timePeriod: z.enum(CLASS_TIME_PERIODS).optional().nullable(),
    sessionTime: z
      .string()
      .trim()
      .max(30, "Time label must be at most 30 characters.")
      .optional()
      .default(""),
    isActive: z.boolean().optional().default(true),
    schedules: z.array(classScheduleSlotSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.isIndividual && !data.individualLearnerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["individualLearnerId"],
        message: "Please select a learner for an individual class.",
      });
    }
  });

export type ClassFormValues = z.infer<typeof classFormSchema>;
