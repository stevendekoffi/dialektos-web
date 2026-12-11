"use client";

import * as React from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function PasswordSettingsCard() {
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setPassword("");
      setConfirmPassword("");
      toast.success(
        "Password saved. You can now sign in with Email & Password."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update password."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
      <div className="mb-4 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Account Password
          </h2>
          <p className="text-xs text-slate-500">
            Set or update your password to sign in with Email &amp; Password
            instead of Magic Link.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      ) : null}

      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="settings-new-password"
            className="block text-xs font-medium text-slate-700"
          >
            New password
          </label>
          <Input
            id="settings-new-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="settings-confirm-password"
            className="block text-xs font-medium text-slate-700"
          >
            Confirm password
          </label>
          <Input
            id="settings-confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
          />
        </div>

        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving..." : "Save password"}
        </Button>
      </form>
    </section>
  );
}

