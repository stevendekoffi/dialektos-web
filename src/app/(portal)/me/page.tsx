import type { Metadata } from "next";
import { BookOpen, Calendar, GraduationCap } from "lucide-react";
import { CountryCell } from "@/components/learners/country-cell";
import { LevelBadge } from "@/components/learners/level-badge";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatFcfa } from "@/lib/domain/payment-methods";
import { formatAppDate, formatDatesInText } from "@/lib/domain/renewal";

export const metadata: Metadata = {
  title: "My Learning",
};

export const dynamic = "force-dynamic";

export default async function LearnerPortalPage() {
  const { user, supabase } = await requireRole(["learner"]);

  const { data: learner } = await supabase
    .from("learners_overview")
    .select("*")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!learner || !learner.id) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Learning"
          description="Your learner portal account is active."
        />
        <EmptyState
          icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
          title="Enrollment record pending link"
          description="Ask your Dialektos L&D coordinator to link your enrollment email to this portal account."
        />
      </div>
    );
  }

  const { data: events } = await supabase
    .from("learner_events")
    .select("id, type, from_value, to_value, actor_name, created_at")
    .eq("learner_id", learner.id)
    .order("created_at", { ascending: false })
    .limit(12);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${learner.full_name}`}
        description="Your English coaching track, CEFR proficiency level, and subscription schedule."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Current Level
          </p>
          <div className="mt-3 flex items-center gap-2">
            {learner.english_level ? (
              <LevelBadge level={learner.english_level} />
            ) : null}
            {learner.status ? <StatusBadge status={learner.status} /> : null}
          </div>
          {learner.teacher_name ? (
            <p className="mt-3 text-xs text-slate-500">
              Coach: <span className="font-medium text-slate-700">{learner.teacher_name}</span>
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Subscription Plan
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-900">
            {learner.plan_name}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Enrolled{" "}
              <span className="font-mono">
                {formatAppDate(learner.enrolled_at)}
              </span>
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Next Payment
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <RenewalBadge daysLeft={Number(learner.days_left ?? 0)} />
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono">
              {formatAppDate(
                learner.next_payment_date ?? learner.renewal_date
              )}
            </span>
          </div>
        </div>
      </div>

      {Number(learner.pending_completion_fcfa ?? 0) > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Installment balance due</p>
          <p className="mt-1 text-xs text-amber-800">
            Remaining balance:{" "}
            <span className="font-mono font-semibold">
              {formatFcfa(Number(learner.pending_completion_fcfa))}
            </span>
            {learner.pending_completion_due_date
              ? ` · Due on ${formatAppDate(learner.pending_completion_due_date)}`
              : ""}
            .
          </p>
        </div>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Profile &amp; Activity Timeline
          </h2>
          {learner.country_code ? (
            <CountryCell countryCode={learner.country_code} />
          ) : null}
        </div>

        {(events ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No recent updates logged.</p>
        ) : (
          <ul className="space-y-3">
            {(events ?? []).map((evt) => (
              <li
                key={evt.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2.5 text-xs last:border-b-0 last:pb-0"
              >
                <span className="text-slate-700">
                  {evt.from_value ? (
                    <span className="text-slate-400">
                      {formatDatesInText(evt.from_value)} →{" "}
                    </span>
                  ) : null}
                  <span className="font-medium text-slate-900">
                    {formatDatesInText(evt.to_value)}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {formatAppDate(evt.created_at)} · {evt.actor_name}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
