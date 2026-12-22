import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getDefaultRouteForRole,
  isStaffRole,
  STAFF_ROLES,
  type AppRole,
} from "@/lib/auth/paths";
import {
  getFirstAllowedStaffPath,
  resolveEffectivePermissions,
  type AppPermission,
} from "@/lib/auth/permissions";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  permissions: AppPermission[];
  jobTitle: string;
  avatarUrl: string | null;
}

export interface AuthContext {
  user: AuthUser;
  supabase: SupabaseClient<Database>;
}

export const getCurrentUser = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, permissions, job_title, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  const role: AppRole = profile?.role ?? "learner";
  const email = profile?.email ?? user.email ?? "";
  const fullName =
    profile?.full_name?.trim() ||
    email.split("@")[0] ||
    "Dialektos User";

  const permissions = resolveEffectivePermissions(
    role,
    profile?.permissions ?? null
  );

  return {
    user: {
      id: user.id,
      email,
      fullName,
      role,
      permissions,
      jobTitle:
        profile?.job_title?.trim() ||
        (role === "admin"
          ? "Administrator"
          : role === "ops"
            ? "L&D Operations"
            : role === "teacher"
              ? "Coach"
              : "Learner"),
      avatarUrl: profile?.avatar_url ?? null,
    },
    supabase,
  };
});

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getCurrentUser();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export async function requireRole(
  allowedRoles: readonly AppRole[]
): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!allowedRoles.includes(ctx.user.role)) {
    redirect(getDefaultRouteForRole(ctx.user.role));
  }
  return ctx;
}

export async function requirePermission(
  permission: AppPermission
): Promise<AuthContext> {
  const ctx = await requireRole(STAFF_ROLES);
  if (!ctx.user.permissions.includes(permission)) {
    const fallback = isStaffRole(ctx.user.role)
      ? getFirstAllowedStaffPath(ctx.user.role, ctx.user.permissions)
      : getDefaultRouteForRole(ctx.user.role);
    redirect(fallback);
  }
  return ctx;
}

export async function requireAnyPermission(
  permissions: readonly AppPermission[]
): Promise<AuthContext> {
  const ctx = await requireRole(STAFF_ROLES);
  if (!permissions.some((p) => ctx.user.permissions.includes(p))) {
    const fallback = isStaffRole(ctx.user.role)
      ? getFirstAllowedStaffPath(ctx.user.role, ctx.user.permissions)
      : getDefaultRouteForRole(ctx.user.role);
    redirect(fallback);
  }
  return ctx;
}

export async function requireAnyStaffAction(
  allowedRoles: readonly AppRole[] = STAFF_ROLES,
  requiredPermissions: readonly AppPermission[]
): Promise<AuthContext> {
  const ctx = await getCurrentUser();
  if (!ctx) {
    throw new Error("Authentication required. Please sign in again.");
  }
  if (!allowedRoles.includes(ctx.user.role)) {
    throw new Error("You do not have permission to perform this action.");
  }
  if (!requiredPermissions.some((p) => ctx.user.permissions.includes(p))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return ctx;
}

export async function requireStaffAction(
  allowedRoles: readonly AppRole[] = STAFF_ROLES,
  requiredPermission?: AppPermission
): Promise<AuthContext> {
  const ctx = await getCurrentUser();
  if (!ctx) {
    throw new Error("Authentication required. Please sign in again.");
  }
  if (!allowedRoles.includes(ctx.user.role)) {
    throw new Error("You do not have permission to perform this action.");
  }
  if (
    requiredPermission &&
    !ctx.user.permissions.includes(requiredPermission)
  ) {
    throw new Error(
      `Missing permission (${requiredPermission}) to perform this action.`
    );
  }
  return ctx;
}
