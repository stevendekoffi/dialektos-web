import { z } from "zod";
import { APP_ROLES } from "@/lib/auth/paths";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

const permissionEnum = z.enum(ALL_PERMISSIONS);

export const provisionUserSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required."),
    email: z.string().trim().toLowerCase().email("Valid email address required."),
    role: z.enum(APP_ROLES),
    jobTitle: z.string().trim().max(80).optional().default(""),
    permissions: z.array(permissionEnum).optional(),
    mode: z.enum(["invite", "password"]).default("password"),
    password: z.string().optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "password" && data.password.length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Password must be at least 8 characters.",
      });
    }
  });

export type ProvisionUserValues = z.infer<typeof provisionUserSchema>;

export const updateRoleSchema = z.object({
  profileId: z.string().uuid("Valid user ID required."),
  role: z.enum(APP_ROLES),
});

export const updatePermissionsSchema = z.object({
  profileId: z.string().uuid("Valid user ID required."),
  permissions: z.array(permissionEnum),
});
