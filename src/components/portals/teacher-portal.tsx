"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, Phone, Users } from "lucide-react";
import { toast } from "sonner";
import { CountryCell } from "@/components/learners/country-cell";
import { LevelBadge } from "@/components/learners/level-badge";
import { StatusBadge } from "@/components/learners/status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { addTeacherNoteAction } from "@/app/(teacher)/teach/actions";
import type { CefrLevel } from "@/lib/domain/cefr";
import { formatAppDate } from "@/lib/domain/renewal";
import type { LearnerStatus } from "@/lib/domain/status";

export interface TeacherPortalLearner {
  id: string;
  fullName: string;
  email: string;
  companyName: string | null;
  countryCode: string;
  englishLevel: CefrLevel;
  status: LearnerStatus;
  notes: string;
  recentNotes: Array<{
    id: string;
    toValue: string | null;
    actorName: string;
    createdAt: string;
  }>;
}

export interface TeacherPortalData {
  teacherName: string;
  email: string;
  phone: string;
  classesTaught: CefrLevel[];
  paymentMethods: Array<{ method: string; phoneNumber: string }>;
  learners: TeacherPortalLearner[];
}

export function TeacherPortal({ data }: { data: TeacherPortalData | null }) {
  const router = useRouter();
  const [noteInputs, setNoteInputs] = React.useState<Record<string, string>>({});
  const [savingId, setSavingId] = React.useState<string | null>(null);

  if (!data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Teaching"
          description="Your teacher profile is not linked to an instructor record yet."
        />
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="Teacher profile pending link"
          description="Ask an administrator to match your account email with your Dialektos teacher profile."
        />
      </div>
    );
  }

  async function handleAddNote(learnerId: string) {
    const text = noteInputs[learnerId]?.trim() ?? "";
    if (!text) return;

    setSavingId(learnerId);
    try {
      const res = await addTeacherNoteAction({ learnerId, note: text });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Coaching note saved.");
      setNoteInputs((prev) => ({ ...prev, [learnerId]: "" }));
      router.refresh();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${data.teacherName}`}
        description="Assigned learners, CEFR classes taught, and coaching session notes."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Classes Taught (CEFR)
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.classesTaught.length > 0 ? (
              data.classesTaught.map((level) => (
                <LevelBadge key={level} level={level} />
              ))
            ) : (
              <p className="text-sm text-slate-500">No classes assigned yet.</p>
            )}
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono">{data.phone}</span>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Payout Methods
          </h2>
          {data.paymentMethods.length > 0 ? (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.paymentMethods.map((pm) => (
                <div
                  key={pm.method}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {pm.method}
                  </p>
                  <p className="font-mono text-xs text-slate-600">
                    {pm.phoneNumber}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              No payout methods on file yet.
            </p>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Assigned Learners ({data.learners.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Learners directly assigned to you. Log session notes after each call.
          </p>
        </div>

        {data.learners.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              title="No learners assigned yet"
              description="Once staff assigns learners to you, they will appear here automatically."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.learners.map((learner) => (
              <div key={learner.id} className="space-y-3 px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={learner.fullName} size="md" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {learner.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {learner.email}
                        {learner.companyName ? ` · ${learner.companyName}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <LevelBadge level={learner.englishLevel} />
                    <CountryCell countryCode={learner.countryCode} />
                    <StatusBadge status={learner.status} />
                  </div>
                </div>

                {learner.recentNotes.length > 0 ? (
                  <div className="space-y-1.5 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    {learner.recentNotes.slice(0, 3).map((evt) => (
                      <p key={evt.id}>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatAppDate(evt.createdAt)}
                        </span>{" "}
                        · {evt.toValue}
                      </p>
                    ))}
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <Input
                    value={noteInputs[learner.id] ?? ""}
                    onChange={(e) =>
                      setNoteInputs((prev) => ({
                        ...prev,
                        [learner.id]: e.target.value,
                      }))
                    }
                    placeholder="Add a coaching progress note..."
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={
                      savingId === learner.id ||
                      !(noteInputs[learner.id]?.trim() ?? "")
                    }
                    onClick={() => void handleAddNote(learner.id)}
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save note</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
