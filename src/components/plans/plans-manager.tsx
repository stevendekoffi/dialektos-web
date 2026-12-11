"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PlanFormDrawer } from "@/components/plans/plan-form-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/lib/data/types";

function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export function PlansManager({ plans }: { plans: Plan[] }) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingPlan, setEditingPlan] = React.useState<Plan | null>(null);

  const handleOpenAdd = () => {
    setEditingPlan(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (plan: Plan) => {
    setEditingPlan(plan);
    setDrawerOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Subscription Plans"
        description="B2B English coaching tiers, durations, monthly call allowances, and editable pricing in FCFA."
        actions={
          <Button variant="primary" onClick={handleOpenAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add plan
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((plan) => (
          <article
            key={plan.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-card"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {plan.name}
                </h2>
                <Badge variant={plan.isActive ? "success" : "neutral"}>
                  {plan.isActive ? "Active" : "Archived"}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {plan.description || "Custom coaching subscription tier."}
              </p>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-2xl font-bold text-slate-900">
                    {formatFcfa(plan.priceAmount)}
                    <span className="text-xs font-normal text-slate-500">
                      {" "}
                      / {plan.billingPeriodDays} days
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {plan.sessionsPerMonth} live calls per month
                  </p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenEdit(plan)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit plan
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <PlanFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        plan={editingPlan}
      />
    </div>
  );
}
