"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireStaffAction } from "@/lib/auth/session";
import type { AppRole } from "@/lib/auth/paths";
import {
  DEFAULT_OPS_PERMISSIONS,
  resolveEffectivePermissions,
  type AppPermission,
} from "@/lib/auth/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  provisionUserSchema,
  updatePermissionsSchema,
  updateRoleSchema,
  type ProvisionUserValues,
} from "@/lib/validation/team";

export type TeamActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface TeamMemberRow {
  id: string;
  fullName: string;
  email: string;
  role: AppRole;
  permissions: AppPermission[];
  jobTitle: string;
  createdAt: string;
}

export async function provisionUserAction(
  input: ProvisionUserValues
): Promise<TeamActionResult<TeamMemberRow>> {
  const parsed = provisionUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid user details.",
    };
  }

  try {
    await requireStaffAction(["admin"]);
    const adminClient = createSupabaseAdminClient();
    const { fullName, email, role, jobTitle, permissions, mode, password } =
      parsed.data;

    const { data: existingProfile } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (existingProfile) {
      return {
        ok: false,
        error: "An account with this email address already exists.",
      };
    }

    const requestHeaders = await headers();
    const host =
      requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
    const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      (host ? `${proto}://${host}` : "http://localhost:3000");

    let createdUserId: string | undefined;

    if (mode === "invite") {
      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
        email,
        {
          redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
          data: { full_name: fullName },
        }
      );
      if (error || !data.user) {
        return {
          ok: false,
          error: error?.message ?? "Failed to send email invitation.",
        };
      }
      createdUserId = data.user.id;
    } else {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error || !data.user) {
        return {
          ok: false,
          error: error?.message ?? "Failed to create user account.",
        };
      }
      createdUserId = data.user.id;
    }

    const resolvedTitle =
      jobTitle.trim() ||
      (role === "admin"
        ? "Administrator"
        : role === "ops"
          ? "L&D Operations"
          : role === "teacher"
            ? "Coach"
            : "Learner");

    const storedPermissions: string[] | null =
      role === "ops"
        ? permissions ?? [...DEFAULT_OPS_PERMISSIONS]
        : null;

    const { data: profileRow, error: profileError } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: createdUserId,
          full_name: fullName,
          email,
          role,
          permissions: storedPermissions,
          job_title: resolvedTitle,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (profileError || !profileRow) {
      return {
        ok: false,
        error: profileError?.message ?? "Failed to save user profile.",
      };
    }

    if (role === "teacher") {
      await adminClient
        .from("teachers")
        .update({ profile_id: createdUserId })
        .eq("email", email);
    } else if (role === "learner") {
      await adminClient
        .from("learners")
        .update({ profile_id: createdUserId })
        .eq("email", email);
    }

    revalidatePath("/settings");
    return {
      ok: true,
      data: {
        id: profileRow.id,
        fullName: profileRow.full_name,
        email: profileRow.email,
        role: profileRow.role,
        permissions: resolveEffectivePermissions(
          profileRow.role,
          profileRow.permissions
        ),
        jobTitle: profileRow.job_title,
        createdAt: profileRow.created_at,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to add team member.",
    };
  }
}

export async function updateUserRoleAction(
  profileId: string,
  role: AppRole
): Promise<TeamActionResult<void>> {
  const parsed = updateRoleSchema.safeParse({ profileId, role });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid role update.",
    };
  }

  try {
    const ctx = await requireStaffAction(["admin"]);
    if (
      parsed.data.profileId === ctx.user.id &&
      parsed.data.role !== "admin"
    ) {
      return {
        ok: false,
        error: "You cannot remove your own administrator privileges.",
      };
    }

    const nextPermissions =
      parsed.data.role === "ops" ? [...DEFAULT_OPS_PERMISSIONS] : null;

    const { error } = await ctx.supabase
      .from("profiles")
      .update({
        role: parsed.data.role,
        permissions: nextPermissions,
      })
      .eq("id", parsed.data.profileId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/settings");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update role.",
    };
  }
}

export async function updateUserPermissionsAction(
  profileId: string,
  permissions: AppPermission[]
): Promise<TeamActionResult<void>> {
  const parsed = updatePermissionsSchema.safeParse({ profileId, permissions });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid permissions list.",
    };
  }

  try {
    const ctx = await requireStaffAction(["admin"]);
    if (parsed.data.profileId === ctx.user.id) {
      return {
        ok: false,
        error: "Administrators always retain full platform permissions.",
      };
    }

    const { error } = await ctx.supabase
      .from("profiles")
      .update({ permissions: parsed.data.permissions })
      .eq("id", parsed.data.profileId);

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/settings");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to save permissions.",
    };
  }
}
