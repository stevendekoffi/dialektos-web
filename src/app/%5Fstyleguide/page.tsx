import { notFound } from "next/navigation";
import { Download, Search, UserPlus } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireRole } from "@/lib/auth/session";
import { CountryCell } from "@/components/learners/country-cell";
import { LevelBadge } from "@/components/learners/level-badge";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

export default async function StyleguidePage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const ctx = await requireRole(STAFF_ROLES);

  return (
    <div className="min-h-screen bg-surface-canvas">
      <AppHeader user={ctx.user} />
      <main className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dialektos UI Styleguide
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Design tokens, typography, badges, and primitives extracted from the
            reference screen.
          </p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">Buttons</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add learner
            </Button>
            <Button variant="secondary">
              <Download className="h-4 w-4" aria-hidden="true" />
              Export Excel
            </Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Delete</Button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">
            Badges &amp; Table Cells
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Avatar name="Alejandro Morales" />
            <LevelBadge level="B2" />
            <LevelBadge level="C1" />
            <RenewalBadge daysLeft={3} />
            <RenewalBadge daysLeft={18} />
            <RenewalBadge daysLeft={-2} />
            <CountryCell countryCode="ES" />
            <StatusBadge status="active" />
            <StatusBadge status="paused" />
            <StatusBadge status="churn" />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">Inputs</h2>
          <div className="mt-4 max-w-sm">
            <Input
              placeholder="Filter by email or learner name..."
              leadingIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
