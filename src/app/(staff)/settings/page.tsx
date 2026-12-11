import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { PasswordSettingsCard } from "@/components/settings/password-settings-card";
import { TeamManagement } from "@/components/settings/team-management";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { resolveEffectivePermissions } from "@/lib/auth/permissions";
import { requireRole } from "@/lib/auth/session";
import type { TeamMemberRow } from "@/app/(staff)/settings/actions";

export const metadata: Metadata = {
  title: "Settings",
};

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, supabase } = await requireRole(STAFF_ROLES);

  const { data: profileRows } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, permissions, job_title, created_at")
    .order("created_at", { ascending: true });

  const members: TeamMemberRow[] = (profileRows ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    permissions: resolveEffectivePermissions(row.role, row.permissions),
    jobTitle: row.job_title,
    createdAt: row.created_at,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Signed-in workspace profile, team permissions, and portal invitations."
      />

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.fullName} size="lg" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {user.fullName}
              </h2>
              <p className="text-xs text-slate-500">
                {user.email} · {user.jobTitle}
              </p>
            </div>
          </div>
          <Badge variant={user.role === "admin" ? "success" : "neutral"}>
            {user.role === "admin" ? "Administrator" : "L&D Operations"}
          </Badge>
        </div>
      </section>

      <PasswordSettingsCard />

      <TeamManagement
        currentUserId={user.id}
        currentUserRole={user.role}
        members={members}
      />
    </div>
  );
}
