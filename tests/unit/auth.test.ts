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
  it("hides Finance and plan pricing edits from default Ops accounts", () => {
    const opsPerms = resolveEffectivePermissions("ops", null);
    expect(opsPerms).toContain("learners:read");
    expect(opsPerms).toContain("learners:write");
    expect(opsPerms).not.toContain("finance:read");
    expect(opsPerms).not.toContain("plans:write");

    expect(hasPermission("ops", null, "finance:read")).toBe(false);
    expect(hasPermission("admin", null, "finance:read")).toBe(true);
    expect(hasPermission("admin", [], "plans:write")).toBe(true);
  });

  it("respects explicit Ops permissions overrides and resolves landing routes", () => {
    expect(getRequiredPermissionForStaffPath("/finance")).toBe("finance:read");
    expect(getRequiredPermissionForStaffPath("/learners")).toBe("learners:read");
    expect(
      getFirstAllowedStaffPath("ops", ["teachers:read", "dashboard:read"])
    ).toBe("/teachers");
  });
});
