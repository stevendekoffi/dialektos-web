import type { AppRole } from "@/lib/auth/paths";

export const ALL_PERMISSIONS = [
  "learners:read",
  "learners:profile",
  "learners:write",
  "learners:progress_report",
  "learners:export",
  "teachers:read",
  "teachers:write",
  "operations:read",
  "operations:write",
  "operations:export",
  "plans:read",
  "plans:write",
  "finance:read",
  "finance_ops:read",
  "finance_ops:write",
  "finance_ops:export",
  "dashboard:read",
] as const;

export type AppPermission = (typeof ALL_PERMISSIONS)[number];

export const DEFAULT_OPS_PERMISSIONS: readonly AppPermission[] = [
  "learners:read",
  "learners:profile",
  "learners:write",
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
  category: "Operations" | "Exports" | "Finance & Pricing";
}

export const PERMISSION_CATALOG: readonly PermissionMeta[] = [
  {
    key: "learners:read",
    label: "Learners Directory (View)",
    description: "Browse the full learners list and search directory (/learners).",
    category: "Operations",
  },
  {
    key: "learners:profile",
    label: "Learners — Individual Profile (View)",
    description:
      "Open an individual learner's profile (/learners/[id]) from Operations, Schedule, Classes, Check-ins, or Teachers without accessing the full directory.",
    category: "Operations",
  },
  {
    key: "learners:write",
    label: "Learners (Manage)",
    description: "Add, edit, pause, renew, and delete learners.",
    category: "Operations",
  },
  {
    key: "learners:progress_report",
    label: "Learners — Progress Report (View)",
    description:
      "Access individual learner progress reports, speaking averages, CEFR benchmarks, and weak unit tests.",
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
    key: "learners:export",
    label: "Learners — Export Excel",
    description: "Show Export Excel button on Learners and allow .xlsx downloads.",
    category: "Exports",
  },
  {
    key: "operations:export",
    label: "Operations — Export Excel",
    description: "Show Export Excel button on Operations (Actions Report) and allow .xlsx downloads.",
    category: "Exports",
  },
  {
    key: "finance_ops:export",
    label: "Finance Operations — Export Excel",
    description: "Show Export Excel button on Finance Operations and allow .xlsx downloads.",
    category: "Exports",
  },
  {
    key: "finance:read",
    label: "Finance Dashboard (View)",
    description: "View collected revenue, monthly trends, cashflow, and due completions.",
    category: "Finance & Pricing",
  },
  {
    key: "finance_ops:read",
    label: "Finance Operations (View)",
    description: "View Other Income and Tracked Expenses on /finance/operations.",
    category: "Finance & Pricing",
  },
  {
    key: "finance_ops:write",
    label: "Finance Operations (Record & Track)",
    description: "Record income, track expenses, edit, and delete Finance Operations entries.",
    category: "Finance & Pricing",
  },
  {
    key: "plans:write",
    label: "Plans (Create & Edit Prices)",
    description: "Modify FCFA plan pricing, billing durations, and add plans.",
    category: "Finance & Pricing",
  },
];

export function canAccessFinanceOperations(
  permissions: readonly AppPermission[]
): boolean {
  return (
    permissions.includes("finance_ops:read") ||
    permissions.includes("finance_ops:write")
  );
}

export function canViewLearnerProfile(
  permissions: readonly AppPermission[]
): boolean {
  return (
    permissions.includes("learners:read") ||
    permissions.includes("learners:profile")
  );
}

export function canViewLearnerFinancials(
  permissions: readonly AppPermission[]
): boolean {
  return (
    permissions.includes("learners:read") ||
    permissions.includes("learners:write") ||
    permissions.includes("finance:read")
  );
}

export function isStaffPathAllowed(
  role: AppRole,
  explicitPermissions: readonly string[] | null | undefined,
  pathname: string
): boolean {
  if (
    pathname === "/finance/operations" ||
    pathname.startsWith("/finance/operations/")
  ) {
    return (
      hasPermission(role, explicitPermissions, "finance_ops:read") ||
      hasPermission(role, explicitPermissions, "finance_ops:write")
    );
  }
  if (/^\/learners\/[^/]+\/report(?:\/|$)/.test(pathname)) {
    return hasPermission(role, explicitPermissions, "learners:progress_report");
  }
  if (/^\/learners\/[^/]+(?:\/|$)/.test(pathname)) {
    return (
      hasPermission(role, explicitPermissions, "learners:read") ||
      hasPermission(role, explicitPermissions, "learners:profile")
    );
  }
  const requiredPerm = getRequiredPermissionForStaffPath(pathname);
  if (!requiredPerm) return true;
  return hasPermission(role, explicitPermissions, requiredPerm);
}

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
  if (pathname === "/api/operations/export") return "operations:export";
  if (pathname === "/api/finance/operations/export") return "finance_ops:export";
  if (pathname === "/operations" || pathname.startsWith("/operations/")) {
    return "operations:read";
  }
  if (/^\/learners\/[^/]+\/report(?:\/|$)/.test(pathname)) {
    return "learners:progress_report";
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
  if (
    pathname === "/finance/operations" ||
    pathname.startsWith("/finance/operations/")
  ) {
    return "finance_ops:read";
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
    { href: "/finance/operations", perm: "finance_ops:read" },
    { href: "/finance/operations", perm: "finance_ops:write" },
  ];

  for (const item of candidates) {
    if (hasPermission(role, explicitPermissions, item.perm)) {
      return item.href;
    }
  }
  return "/settings";
}
