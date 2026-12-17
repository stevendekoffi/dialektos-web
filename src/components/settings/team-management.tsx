"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Lock, Mail, ShieldCheck, SlidersHorizontal, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AppRole } from "@/lib/auth/paths";
import {
  DEFAULT_OPS_PERMISSIONS,
  PERMISSION_CATALOG,
  type AppPermission,
} from "@/lib/auth/permissions";
import {
  provisionUserAction,
  updateUserPermissionsAction,
  updateUserRoleAction,
  type TeamMemberRow,
} from "@/app/(staff)/settings/actions";

interface TeamManagementProps {
  currentUserId: string;
  currentUserRole: AppRole;
  members: TeamMemberRow[];
}

const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  ops: "Ops",
  teacher: "Teacher",
  learner: "Learner",
};

const ROLE_BADGE_VARIANT: Record<
  AppRole,
  "success" | "warning" | "neutral" | "danger" | "mono"
> = {
  admin: "success",
  ops: "neutral",
  teacher: "warning",
  learner: "neutral",
};

function PermissionChecklist({
  selected,
  onChange,
  disabled,
}: {
  selected: AppPermission[];
  onChange: (next: AppPermission[]) => void;
  disabled?: boolean;
}) {
  const selectedSet = new Set(selected);

  function toggle(key: AppPermission) {
    if (selectedSet.has(key)) {
      onChange(selected.filter((p) => p !== key));
    } else {
      onChange([...selected, key]);
    }
  }

  return (
    <div className="space-y-2">
      {PERMISSION_CATALOG.map((perm) => {
        const checked = selectedSet.has(perm.key);
        const isFinance = perm.category === "Finance & Pricing";
        const isExport = perm.category === "Exports";
        return (
          <label
            key={perm.key}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 transition-colors hover:bg-slate-100/70"
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => toggle(perm.key)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-900">
                  {perm.label}
                </span>
                {isFinance ? (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    Sensitive
                  </span>
                ) : isExport ? (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                    <Download className="h-2.5 w-2.5" aria-hidden="true" />
                    Export
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-slate-500">{perm.description}</p>
            </div>
          </label>
        );
      })}
    </div>
  );
}

export function TeamManagement({
  currentUserId,
  currentUserRole,
  members,
}: TeamManagementProps) {
  const router = useRouter();
  const isAdmin = currentUserRole === "admin";

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<AppRole>("ops");
  const [jobTitle, setJobTitle] = React.useState("");
  const [opsPermissions, setOpsPermissions] = React.useState<AppPermission[]>([
    ...DEFAULT_OPS_PERMISSIONS,
  ]);
  const [mode, setMode] = React.useState<"password" | "invite">("password");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  const [editingMemberId, setEditingMemberId] = React.useState<string | null>(
    null
  );
  const [memberPermDraft, setMemberPermDraft] = React.useState<AppPermission[]>(
    []
  );
  const [savingPerms, setSavingPerms] = React.useState(false);

  async function handleProvision(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await provisionUserAction({
        fullName,
        email,
        role,
        jobTitle,
        permissions: role === "ops" ? opsPermissions : undefined,
        mode,
        password,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        mode === "invite"
          ? `Invitation sent to ${res.data.email}.`
          : `Account created for ${res.data.fullName}.`
      );
      setFullName("");
      setEmail("");
      setJobTitle("");
      setPassword("");
      setOpsPermissions([...DEFAULT_OPS_PERMISSIONS]);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(profileId: string, nextRole: AppRole) {
    setUpdatingId(profileId);
    try {
      const res = await updateUserRoleAction(profileId, nextRole);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (editingMemberId === profileId) {
        setEditingMemberId(null);
      }
      toast.success("Role updated.");
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSavePermissions(profileId: string) {
    setSavingPerms(true);
    try {
      const res = await updateUserPermissionsAction(profileId, memberPermDraft);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Access permissions updated.");
      setEditingMemberId(null);
      router.refresh();
    } finally {
      setSavingPerms(false);
    }
  }

  if (!isAdmin) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Team &amp; Portal Access
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Only Administrators can invite new users or modify role
              permissions. Contact an Admin if you need access to restricted
              modules such as Finance.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-5">
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">
            Invite or Create User
          </h2>
        </div>

        <form onSubmit={handleProvision} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="team-full-name"
              className="block text-xs font-medium text-slate-700"
            >
              Full name
            </label>
            <Input
              id="team-full-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Amélie Moreau"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="team-email"
              className="block text-xs font-medium text-slate-700"
            >
              Email address
            </label>
            <Input
              id="team-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@company.com"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Role
              </label>
              <Select
                value={role}
                onValueChange={(val) => setRole(val as AppRole)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ops">Ops (Staff)</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="teacher">Teacher (/teach)</SelectItem>
                  <SelectItem value="learner">Learner (/me)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="team-job-title"
                className="block text-xs font-medium text-slate-700"
              >
                Job title (optional)
              </label>
              <Input
                id="team-job-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. L&D Operations"
              />
            </div>
          </div>

          {role === "ops" ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Module Permissions
                </span>
                <span className="text-[11px] text-slate-500">
                  Finance &amp; exports off by default
                </span>
              </div>
              <PermissionChecklist
                selected={opsPermissions}
                onChange={setOpsPermissions}
              />
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              {role === "admin"
                ? "Admins have unrestricted access to all modules including Finance, Pricing, and Team Settings."
                : role === "teacher"
                  ? "Teachers only see /teach (their assigned learners and notes). Finance and other staff views are blocked."
                  : "Learners only see /me (their own level, plan, and renewal schedule)."}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Onboarding method
            </label>
            <Select
              value={mode}
              onValueChange={(val) => setMode(val as "password" | "invite")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="password">
                  Set temporary password (instant)
                </SelectItem>
                <SelectItem value="invite">
                  Send invitation email (requires SMTP)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {mode === "password" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="team-temp-password"
                className="block text-xs font-medium text-slate-700"
              >
                Temporary password
              </label>
              <Input
                id="team-temp-password"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                Sends a one-time onboarding email linking directly to{" "}
                <code className="font-mono">/reset-password</code>. Matching
                Teacher or Learner profiles by email are linked automatically.
              </span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            {submitting
              ? "Saving..."
              : mode === "invite"
                ? "Send invitation"
                : "Create account"}
          </Button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-card lg:col-span-7">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Users &amp; Access Control ({members.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Control which modules and Excel exports each Ops team member can
            access. Finance, pricing edits, and exports are off by default.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {members.map((member) => {
            const isSelf = member.id === currentUserId;
            const isEditingPerms = editingMemberId === member.id;
            const hasFinance = member.permissions.includes("finance:read");
            const exportCount = [
              "learners:export",
              "operations:export",
              "finance_ops:export",
            ].filter((p) => member.permissions.includes(p as AppPermission)).length;

            return (
              <div key={member.id} className="px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={member.fullName || member.email} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {member.fullName || member.email}
                        </p>
                        {isSelf ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            You
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {member.email}
                        {member.jobTitle ? ` · ${member.jobTitle}` : ""}
                      </p>
                      {member.role === "ops" ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {member.permissions.length} permissions ·{" "}
                          {hasFinance ? (
                            <span className="font-medium text-amber-700">
                              Finance visible
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700">
                              Finance hidden
                            </span>
                          )}
                          {" · "}
                          {exportCount > 0 ? (
                            <span className="font-medium text-amber-700">
                              {exportCount} {exportCount === 1 ? "export" : "exports"} enabled
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700">
                              Exports blocked
                            </span>
                          )}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant={ROLE_BADGE_VARIANT[member.role]}>
                      {ROLE_LABELS[member.role]}
                    </Badge>

                    {member.role === "ops" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (isEditingPerms) {
                            setEditingMemberId(null);
                          } else {
                            setEditingMemberId(member.id);
                            setMemberPermDraft(member.permissions);
                          }
                        }}
                      >
                        <SlidersHorizontal
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{isEditingPerms ? "Close" : "Permissions"}</span>
                      </Button>
                    ) : null}

                    <Select
                      value={member.role}
                      disabled={isSelf || updatingId === member.id}
                      onValueChange={(val) =>
                        void handleRoleChange(member.id, val as AppRole)
                      }
                    >
                      <SelectTrigger
                        aria-label={`Role for ${member.email}`}
                        className="h-8 w-28 text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="ops">Ops</SelectItem>
                        <SelectItem value="teacher">Teacher</SelectItem>
                        <SelectItem value="learner">Learner</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {isEditingPerms && member.role === "ops" ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <PermissionChecklist
                      selected={memberPermDraft}
                      onChange={setMemberPermDraft}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingMemberId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={savingPerms}
                        onClick={() => void handleSavePermissions(member.id)}
                      >
                        {savingPerms ? "Saving..." : "Save permissions"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
