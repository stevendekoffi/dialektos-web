import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { requirePermission } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";
import { CEFR_LEVELS, formatCefrLabel } from "@/lib/domain/cefr";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await requirePermission("dashboard:read");
  const repo = getLearnerRepository(ctx.supabase);
  const [counts, plans, allLearners] = await Promise.all([
    repo.counts(),
    repo.listPlans(),
    repo.exportRows({ q: "", sortField: "name", sortDir: "asc" }),
  ]);

  const levelBreakdown = CEFR_LEVELS.map((level) => ({
    level,
    count: allLearners.filter((l) => l.englishLevel === level).length,
  }));

  const planBreakdown = plans.map((plan) => ({
    plan,
    count: allLearners.filter((l) => l.planId === plan.id).length,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Operational metrics across learner status, upcoming renewals, subscription plans, and CEFR distribution."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-slate-500">All learners</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {counts.all}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-slate-500">Active</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700">
            {counts.active}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-slate-500">Paused</p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-600">
            {counts.paused}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-slate-500">Churn</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-700">
            {counts.churn}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 shadow-card">
          <p className="text-xs font-medium text-rose-700">
            Expiring ≤ 7 days
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-rose-700">
            {counts.urgent}
          </p>
        </div>
        <div className="rounded-xl border border-rose-300 bg-rose-50/80 p-5 shadow-card">
          <p className="text-xs font-medium text-rose-800">Expired</p>
          <p className="mt-2 font-mono text-2xl font-bold text-rose-800">
            {counts.expired}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">
            CEFR Level Distribution
          </h2>
          <div className="mt-4 space-y-3">
            {levelBreakdown.map((item) => {
              const pct =
                counts.all > 0
                  ? Math.round((item.count / counts.all) * 100)
                  : 0;
              return (
                <div key={item.level} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-slate-700">
                      {formatCefrLabel(item.level)}
                    </span>
                    <span className="font-mono text-slate-500">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-sm font-semibold text-slate-900">
            Subscription Plan Breakdown
          </h2>
          <div className="mt-4 space-y-3">
            {planBreakdown.map(({ plan, count }) => {
              const pct =
                counts.all > 0 ? Math.round((count / counts.all) * 100) : 0;
              return (
                <div key={plan.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {plan.name}{" "}
                      <span className="text-slate-400">
                        ({plan.sessionsPerMonth} calls/mo)
                      </span>
                    </span>
                    <span className="font-mono text-slate-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
