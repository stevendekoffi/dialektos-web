import { describe, expect, it } from "vitest";
import {
  getDefaultRouteForRole,
  isPathAllowedForRole,
  safeNextPath,
} from "@/lib/auth/paths";
import {
  getFirstAllowedStaffPath,
  getRequiredPermissionForStaffPath,
  hasPermission,
  isStaffPathAllowed,
  resolveEffectivePermissions,
} from "@/lib/auth/permissions";
import { provisionUserSchema } from "@/lib/validation/team";

describe("auth path and role routing helpers", () => {
  it("routes each role to its proper landing workspace", () => {
    expect(getDefaultRouteForRole("admin")).toBe("/learners");
    expect(getDefaultRouteForRole("ops")).toBe("/learners");
    expect(getDefaultRouteForRole("teacher")).toBe("/teach");
    expect(getDefaultRouteForRole("learner")).toBe("/me");
  });

  it("enforces strict route isolation per role", () => {
    expect(isPathAllowedForRole("/learners", "admin")).toBe(true);
    expect(isPathAllowedForRole("/finance", "ops")).toBe(true);
    expect(isPathAllowedForRole("/teach", "ops")).toBe(false);
    expect(isPathAllowedForRole("/me", "admin")).toBe(false);

    expect(isPathAllowedForRole("/teach", "teacher")).toBe(true);
    expect(isPathAllowedForRole("/learners", "teacher")).toBe(false);
    expect(isPathAllowedForRole("/finance", "teacher")).toBe(false);
    expect(isPathAllowedForRole("/api/learners/export", "teacher")).toBe(false);

    expect(isPathAllowedForRole("/me", "learner")).toBe(true);
    expect(isPathAllowedForRole("/teach", "learner")).toBe(false);
    expect(isPathAllowedForRole("/settings", "learner")).toBe(false);
  });

  it("prevents open redirects via safeNextPath", () => {
    expect(safeNextPath("/learners?status=active")).toBe("/learners?status=active");
    expect(safeNextPath("/finance")).toBe("/finance");
    expect(safeNextPath("https://evil.com/phish", "/")).toBe("/");
    expect(safeNextPath("//evil.com", "/")).toBe("/");
    expect(safeNextPath("/\\evil.com", "/")).toBe("/");
    expect(safeNextPath("javascript:alert(1)", "/")).toBe("/");
    expect(safeNextPath("/learners\r\nSet-Cookie: a=1", "/")).toBe("/");
  });
});

describe("provisionUserSchema", () => {
  it("requires password >= 8 chars in password mode", () => {
    const shortRes = provisionUserSchema.safeParse({
      fullName: "Test User",
      email: "Test@Example.com",
      role: "ops",
      mode: "password",
      password: "123",
    });
    expect(shortRes.success).toBe(false);

    const inviteRes = provisionUserSchema.safeParse({
      fullName: "Test User",
      email: " Test@Example.com ",
      role: "teacher",
      mode: "invite",
    });
    expect(inviteRes.success).toBe(true);
    if (inviteRes.success) {
      expect(inviteRes.data.email).toBe("test@example.com");
    }
  });
});

describe("granular staff permissions", () => {
  it("hides Finance, Finance Operations, plan pricing edits, and Excel exports from default Ops accounts", () => {
    const opsPerms = resolveEffectivePermissions("ops", null);
    expect(opsPerms).toContain("learners:read");
    expect(opsPerms).toContain("learners:write");
    expect(opsPerms).not.toContain("finance:read");
    expect(opsPerms).not.toContain("finance_ops:read");
    expect(opsPerms).not.toContain("finance_ops:write");
    expect(opsPerms).not.toContain("finance_ops:export");
    expect(opsPerms).not.toContain("learners:progress_report");
    expect(opsPerms).not.toContain("plans:write");
    expect(opsPerms).not.toContain("learners:export");
    expect(opsPerms).not.toContain("operations:export");

    expect(hasPermission("ops", null, "finance:read")).toBe(false);
    expect(hasPermission("ops", null, "learners:progress_report")).toBe(false);
    expect(hasPermission("ops", null, "finance_ops:read")).toBe(false);
    expect(hasPermission("ops", null, "finance_ops:write")).toBe(false);
    expect(hasPermission("ops", null, "finance_ops:export")).toBe(false);
    expect(hasPermission("ops", null, "learners:export")).toBe(false);
    expect(hasPermission("ops", null, "operations:export")).toBe(false);
    expect(hasPermission("admin", null, "finance:read")).toBe(true);
    expect(hasPermission("admin", null, "learners:progress_report")).toBe(true);
    expect(hasPermission("admin", null, "finance_ops:read")).toBe(true);
    expect(hasPermission("admin", null, "finance_ops:write")).toBe(true);
    expect(hasPermission("admin", null, "finance_ops:export")).toBe(true);
    expect(hasPermission("admin", null, "learners:export")).toBe(true);
    expect(hasPermission("admin", null, "operations:export")).toBe(true);
    expect(hasPermission("admin", [], "plans:write")).toBe(true);
  });

  it("respects explicit Ops permissions overrides and resolves landing routes", () => {
    expect(getRequiredPermissionForStaffPath("/finance")).toBe("finance:read");
    expect(getRequiredPermissionForStaffPath("/finance/operations")).toBe(
      "finance_ops:read"
    );
    expect(getRequiredPermissionForStaffPath("/api/finance/operations/export")).toBe(
      "finance_ops:export"
    );
    expect(getRequiredPermissionForStaffPath("/learners")).toBe("learners:read");
    expect(getRequiredPermissionForStaffPath("/learners/123/report")).toBe(
      "learners:progress_report"
    );
    expect(
      isStaffPathAllowed("ops", ["learners:read"], "/learners/123/report")
    ).toBe(false);
    expect(
      isStaffPathAllowed(
        "ops",
        ["learners:read", "learners:progress_report"],
        "/learners/123/report"
      )
    ).toBe(true);
    expect(getRequiredPermissionForStaffPath("/api/learners/export")).toBe(
      "learners:export"
    );
    expect(getRequiredPermissionForStaffPath("/api/operations/export")).toBe(
      "operations:export"
    );
    expect(
      isStaffPathAllowed("ops", ["finance_ops:read"], "/finance")
    ).toBe(false);
    expect(
      isStaffPathAllowed("ops", ["finance_ops:read"], "/finance/operations")
    ).toBe(true);
    expect(
      isStaffPathAllowed("ops", ["finance_ops:read"], "/api/finance/operations/export")
    ).toBe(false);
    expect(
      isStaffPathAllowed(
        "ops",
        ["finance_ops:read", "finance_ops:export"],
        "/api/finance/operations/export"
      )
    ).toBe(true);
    expect(
      getFirstAllowedStaffPath("ops", ["teachers:read", "dashboard:read"])
    ).toBe("/teachers");
    expect(
      getFirstAllowedStaffPath("ops", ["finance_ops:read"])
    ).toBe("/finance/operations");
  });
});
