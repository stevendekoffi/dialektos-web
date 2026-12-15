import type { AppRole } from "@/lib/auth/paths";

export const ALL_PERMISSIONS = [
  "learners:read",
  "learners:write",
  "learners:export",
  "teachers:read",
  "teachers:write",
  "operations:read",
  "operations:write",
  "plans:read",
  "plans:write",
  "finance:read",
  "dashboard:read",
] as const;

export type AppPermission = (typeof ALL_PERMISSIONS)[number];

export const DEFAULT_OPS_PERMISSIONS: readonly AppPermission[] = [
  "learners:read",
  "learners:write",
  "learners:export",
  "teachers:read",
  "teachers:write",
  "operations:read",
  "operations:write",
  "plans:read",
  "dashboard:read",
];

export interface PermissionMeta {
  key: AppPermission;
  label: string;
  description: string;
  category: "Operations" | "Finance & Pricing";
}

export const PERMISSION_CATALOG: readonly PermissionMeta[] = [
  {
    key: "learners:read",
    label: "Learners (View)",
    description: "Browse learners directory and individual profiles.",
    category: "Operations",
  },
  {
    key: "learners:write",
    label: "Learners (Manage)",
    description: "Add, edit, pause, renew, and delete learners.",
    category: "Operations",
  },
  {
    key: "learners:export",
    label: "Export Excel",
    description: "Download .xlsx exports of learner lists.",
    category: "Operations",
  },
  {
    key: "teachers:read",
    label: "Teachers (View)",
    description: "Browse teachers directory and profiles.",
    category: "Operations",
  },
  {
    key: "teachers:write",
    label: "Teachers (Manage)",
    description: "Add, edit teachers, classes, and payout numbers.",
    category: "Operations",
  },
  {
    key: "operations:read",
    label: "Operations / Actions Report (View)",
    description: "View logged calls, workouts, week-end activities, and unit tests.",
    category: "Operations",
  },
  {
    key: "operations:write",
    label: "Operations / Actions Report (Manage)",
    description: "Log, edit, and delete learner activity reports and scores.",
    category: "Operations",
  },
  {
    key: "plans:read",
    label: "Plans (View)",
    description: "View subscription plans and durations.",
    category: "Operations",
  },
  {
    key: "dashboard:read",
    label: "Dashboard",
    description: "View global learner counts and level breakdowns.",
    category: "Operations",
  },
  {
    key: "finance:read",
    label: "Finance (Revenues & Overdue)",
    description: "View collected revenue, monthly trends, and due completions.",
    category: "Finance & Pricing",
  },
  {
    key: "plans:write",
    label: "Plans (Create & Edit Prices)",
    description: "Modify FCFA plan pricing, billing durations, and add plans.",
    category: "Finance & Pricing",
  },
];

export function resolveEffectivePermissions(
  role: AppRole,
  explicitPermissions?: readonly string[] | null
): AppPermission[] {
  if (role === "admin") {
    return [...ALL_PERMISSIONS];
  }
  if (role === "ops") {
    if (!explicitPermissions) {
      return [...DEFAULT_OPS_PERMISSIONS];
    }
    const validSet = new Set<string>(ALL_PERMISSIONS);
    return explicitPermissions.filter((p): p is AppPermission =>
      validSet.has(p)
    );
  }
  return [];
}

export function hasPermission(
  role: AppRole,
  explicitPermissions: readonly string[] | null | undefined,
  required: AppPermission
): boolean {
  return resolveEffectivePermissions(role, explicitPermissions).includes(
    required
  );
}

export function getRequiredPermissionForStaffPath(
  pathname: string
): AppPermission | null {
  if (pathname === "/api/learners/export") return "learners:export";
  if (pathname === "/api/operations/export") return "operations:read";
  if (pathname === "/operations" || pathname.startsWith("/operations/")) {
    return "operations:read";
  }
  if (pathname === "/learners" || pathname.startsWith("/learners/")) {
    return "learners:read";
  }
  if (pathname === "/teachers" || pathname.startsWith("/teachers/")) {
    return "teachers:read";
  }
  if (pathname === "/plans" || pathname.startsWith("/plans/")) {
    return "plans:read";
  }
  if (pathname === "/finance" || pathname.startsWith("/finance/")) {
    return "finance:read";
  }
  if (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/reports" ||
    pathname.startsWith("/reports/")
  ) {
    return "dashboard:read";
  }
  return null;
}

export function getFirstAllowedStaffPath(
  role: AppRole,
  explicitPermissions?: readonly string[] | null
): string {
  const candidates: Array<{ href: string; perm: AppPermission }> = [
    { href: "/learners", perm: "learners:read" },
    { href: "/teachers", perm: "teachers:read" },
    { href: "/operations", perm: "operations:read" },
    { href: "/plans", perm: "plans:read" },
    { href: "/dashboard", perm: "dashboard:read" },
    { href: "/finance", perm: "finance:read" },
  ];

  for (const item of candidates) {
    if (hasPermission(role, explicitPermissions, item.perm)) {
      return item.href;
    }
  }
  return "/settings";
}
