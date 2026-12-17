export const APP_ROLES = ["admin", "ops", "teacher", "learner"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const STAFF_ROLES: readonly AppRole[] = ["admin", "ops"];

export const PUBLIC_AUTH_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
] as const;

export const STAFF_ROUTE_PREFIXES = [
  "/learners",
  "/teachers",
  "/operations",
  "/plans",
  "/finance",
  "/dashboard",
  "/reports",
  "/settings",
  "/api/learners/export",
  "/api/operations/export",
  "/api/finance/operations/export",
  "/_styleguide",
] as const;

export function isStaffRole(role: AppRole): boolean {
  return role === "admin" || role === "ops";
}

export function getDefaultRouteForRole(role: AppRole): string {
  if (isStaffRole(role)) return "/learners";
  if (role === "teacher") return "/teach";
  return "/me";
}

export function isPublicAuthPath(pathname: string): boolean {
  return PUBLIC_AUTH_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isPathAllowedForRole(pathname: string, role: AppRole): boolean {
  if (pathname === "/") return true;
  if (isPublicAuthPath(pathname)) return true;

  if (pathname === "/teach" || pathname.startsWith("/teach/")) {
    return role === "teacher";
  }

  if (pathname === "/me" || pathname.startsWith("/me/")) {
    return role === "learner";
  }

  const isStaffPath = STAFF_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isStaffPath) {
    return isStaffRole(role);
  }

  return isStaffRole(role);
}

/**
 * Prevents open redirects by allowing only relative internal paths.
 */
export function safeNextPath(
  rawNext: string | null | undefined,
  fallback = "/"
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "http://dialektos.local");
    if (parsed.origin !== "http://dialektos.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
