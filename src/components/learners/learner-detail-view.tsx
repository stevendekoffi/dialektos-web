"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Layers,
  Mail,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  RefreshCw,
  Send,
  TrendingUp,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { ChurnLearnerDialog } from "@/components/learners/churn-learner-dialog";
import { CountryCell } from "@/components/learners/country-cell";
import {
  EditTransactionDialog,
  type EditableTransaction,
} from "@/components/learners/edit-transaction-dialog";
import { LearnerFormDrawer } from "@/components/learners/learner-form";
import { LevelBadge } from "@/components/learners/level-badge";
import { PauseLearnerDialog } from "@/components/learners/pause-learner-dialog";
import { RecordCompletionDialog } from "@/components/learners/record-completion-dialog";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { RenewSubscriptionDialog } from "@/components/learners/renew-subscription-dialog";
import { ResumeLearnerDialog } from "@/components/learners/resume-learner-dialog";
import { SendEmailDialog } from "@/components/learners/send-email-dialog";
import { StatusBadge } from "@/components/learners/status-badge";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type {
  LearnerDetail,
  Plan,
  SchoolClass,
  Teacher,
} from "@/lib/data/types";
import { buildLevelProgression } from "@/lib/domain/cefr";
import { formatPhoneNumber } from "@/lib/domain/phone-codes";
import {
  formatAppDate,
  formatDatesInText,
  formatPauseCountdownLabel,
} from "@/lib/domain/renewal";
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildPauseReturnReminderDraft,
  buildPaymentReminderDraft,
} from "@/lib/email/learner-mail";

export interface LearnerDetailViewProps {
  learner: LearnerDetail;
  plans: Plan[];
  teachers: Teacher[];
  classes?: SchoolClass[];
  canBrowseDirectory?: boolean;
  canBrowseOperations?: boolean;
  canWriteLearner?: boolean;
  canViewFinancials?: boolean;
  canViewProgressReport?: boolean;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  status_change: "Status updated",
  level_change: "CEFR level updated",
  plan_change: "Plan updated",
  renewal: "Subscription renewed",
  note: "Operations note",
};

function CollapsibleProfileSection({
  title,
  icon,
  summary,
  headerAction,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  summary?: string;
  headerAction?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className="group flex min-w-0 items-center gap-2 text-left"
        >
          {icon}
          <h2 className="text-sm font-semibold text-slate-900 group-hover:text-brand">
            {title}
          </h2>
          {summary ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {summary}
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-2">
          {headerAction}
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={isOpen ? `Collapse ${title}` : `Expand ${title}`}
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            {isOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen ? children : null}
    </section>
  );
}

export function LearnerDetailView({
  learner,
  plans,
  teachers,
  classes = [],
  canBrowseDirectory = true,
  canBrowseOperations = true,
  canWriteLearner = true,
  canViewFinancials = true,
  canViewProgressReport = false,
}: LearnerDetailViewProps) {
  const [editOpen, setEditOpen] = React.useState(false);
  const [renewOpen, setRenewOpen] = React.useState(false);
  const [completionOpen, setCompletionOpen] = React.useState(false);
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [pauseOpen, setPauseOpen] = React.useState(false);
  const [resumeOpen, setResumeOpen] = React.useState(false);
  const [churnOpen, setChurnOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<EditableTransaction | null>(
    null
  );

  const hasMoreMenuItems = canViewProgressReport || canWriteLearner;

  const formattedPhone = formatPhoneNumber(
    learner.phoneCountryCode,
    learner.phoneNumber
  );

  const levelProgression = React.useMemo(
    () =>
      buildLevelProgression(
        learner.englishLevel,
        learner.events,
        learner.subscriptions
      ),
    [learner.englishLevel, learner.events, learner.subscriptions]
  );

  const handleSendPaymentReminder = () => {
    const draft = buildPaymentReminderDraft(learner);
    const mailtoUrl = buildMailtoUrl(draft);
    const gmailUrl = buildGmailComposeUrl(draft);
    window.location.href = mailtoUrl;
    toast.success(`Payment reminder drafted for ${learner.fullName}`, {
      action: {
        label: "Open in Gmail",
        onClick: () => {
          window.open(gmailUrl, "_blank", "noopener,noreferrer");
        },
      },
    });
  };

  const handleSendPauseReturnReminder = () => {
    const draft = buildPauseReturnReminderDraft(learner);
    const mailtoUrl = buildMailtoUrl(draft);
    const gmailUrl = buildGmailComposeUrl(draft);
    window.location.href = mailtoUrl;
    toast.success(`Pause return reminder drafted for ${learner.fullName}`, {
      action: {
        label: "Open in Gmail",
        onClick: () => {
          window.open(gmailUrl, "_blank", "noopener,noreferrer");
        },
      },
    });
  };

  const frozenSubDays = Math.max(0, learner.frozenDaysLeft ?? learner.daysLeft ?? 0);
  const frozen2ndDays =
    learner.frozenSecondPaymentDaysLeft !== null &&
    learner.frozenSecondPaymentDaysLeft !== undefined
      ? Math.max(0, learner.frozenSecondPaymentDaysLeft)
      : null;

  return (
    <div className="space-y-6">
      {canBrowseDirectory ? (
        <div>
          <Link
            href="/learners"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to learners
          </Link>
        </div>
      ) : canBrowseOperations ? (
        <div>
          <Link
            href="/operations"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Operations
          </Link>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <Avatar name={learner.fullName} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {learner.fullName}
              </h1>
              <StatusBadge status={learner.status} />
              <LevelBadge level={learner.englishLevel} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {learner.email}
              </span>
              {formattedPhone ? (
                <a
                  href={`tel:${formattedPhone.replace(/\s+/g, "")}`}
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 hover:text-brand hover:underline"
                >
                  <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {formattedPhone}
                </a>
              ) : null}
              <CountryCell countryCode={learner.countryCode} />
              {learner.companyName ? (
                <span className="inline-flex items-center gap-1.5">
                  <Building2
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  {learner.companyName}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary">
                <Mail className="h-4 w-4 text-slate-500" aria-hidden="true" />
                Send mail
                <ChevronDown
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {canWriteLearner && learner.status === "paused" ? (
                <DropdownMenuItem onSelect={handleSendPauseReturnReminder}>
                  <BellRing
                    className="h-4 w-4 text-amber-500"
                    aria-hidden="true"
                  />
                  Send pause return reminder
                </DropdownMenuItem>
              ) : null}
              {canViewFinancials ? (
                <DropdownMenuItem onSelect={handleSendPaymentReminder}>
                  <BellRing
                    className="h-4 w-4 text-rose-500"
                    aria-hidden="true"
                  />
                  Send payment reminder
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => setEmailOpen(true)}>
                <Send className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Send custom email
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {canWriteLearner && canViewFinancials ? (
            <Button variant="secondary" onClick={() => setRenewOpen(true)}>
              <RefreshCw className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Renew subscription
            </Button>
          ) : null}
          {canWriteLearner ? (
            <Button variant="primary" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit learner
            </Button>
          ) : null}

          {hasMoreMenuItems ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="secondary"
                  aria-label="More learner lifecycle actions"
                  className="px-2.5"
                >
                  <MoreHorizontal
                    className="h-4 w-4 text-slate-600"
                    aria-hidden="true"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {canViewProgressReport ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/learners/${learner.id}/report`}>
                      <BarChart3
                        className="h-4 w-4 text-brand"
                        aria-hidden="true"
                      />
                      View progress report
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {canWriteLearner && learner.status !== "active" ? (
                  <DropdownMenuItem onSelect={() => setResumeOpen(true)}>
                    <PlayCircle
                      className="h-4 w-4 text-emerald-600"
                      aria-hidden="true"
                    />
                    {learner.status === "paused"
                      ? "Resume from pause"
                      : "Reactivate (return from churn)"}
                  </DropdownMenuItem>
                ) : null}
                {canWriteLearner && learner.status !== "paused" ? (
                  <DropdownMenuItem onSelect={() => setPauseOpen(true)}>
                    <PauseCircle
                      className="h-4 w-4 text-amber-600"
                      aria-hidden="true"
                    />
                    Pause learner
                  </DropdownMenuItem>
                ) : null}
                {canWriteLearner && learner.status !== "churn" ? (
                  <DropdownMenuItem onSelect={() => setChurnOpen(true)}>
                    <UserX
                      className="h-4 w-4 text-rose-500"
                      aria-hidden="true"
                    />
                    Mark as churn
                  </DropdownMenuItem>
                ) : null}
                {canWriteLearner &&
                canViewFinancials &&
                learner.pendingCompletionFcfa > 0 ? (
                  <DropdownMenuItem onSelect={() => setCompletionOpen(true)}>
                    <CheckCircle2
                      className="h-4 w-4 text-amber-500"
                      aria-hidden="true"
                    />
                    Record completion
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {canViewFinancials ? (
            <CollapsibleProfileSection
              title="Current Subscription & History"
              summary={`${learner.subscriptions.length} ${learner.subscriptions.length === 1 ? "record" : "records"}`}
            >

            {learner.status === "paused" ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-amber-950">
                    Paused{" "}
                    {learner.pausedAt
                      ? `since ${formatAppDate(learner.pausedAt)}`
                      : ""}
                    {learner.pauseDays ? ` (${learner.pauseDays}-day pause)` : ""}
                  </p>
                  <p className="text-amber-800">
                    {frozenSubDays > 0 ? (
                      <>
                        <span className="font-mono font-semibold">
                          {frozenSubDays}
                        </span>{" "}
                        subscription {frozenSubDays === 1 ? "day" : "days"}{" "}
                        frozen until return
                      </>
                    ) : (
                      <>0 subscription days remaining — renewal due upon return</>
                    )}
                    {learner.pendingCompletionFcfa > 0 && frozen2ndDays !== null ? (
                      <>
                        {" "}
                        ·{" "}
                        <span className="font-mono font-semibold">
                          {frozen2ndDays}d
                        </span>{" "}
                        frozen for 2nd installment
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleSendPauseReturnReminder}
                  >
                    <BellRing
                      className="h-3.5 w-3.5 text-amber-600"
                      aria-hidden="true"
                    />
                    Send return reminder
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setResumeOpen(true)}
                  >
                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume learner
                  </Button>
                </div>
              </div>
            ) : null}

            {learner.status === "churn" ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-rose-950">
                    Churned
                    {learner.churnedAt
                      ? ` on ${formatAppDate(learner.churnedAt)}`
                      : ""}
                  </p>
                  <p className="mt-0.5 text-rose-800">
                    Day countdown stopped. Payment and Operations history remain
                    preserved.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setResumeOpen(true)}
                >
                  <PlayCircle
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  Reactivate
                </Button>
              </div>
            ) : null}

            {learner.pendingCompletionFcfa > 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-amber-950">
                    2nd installment balance due:{" "}
                    <span className="font-mono">
                      {new Intl.NumberFormat("fr-FR").format(
                        learner.pendingCompletionFcfa
                      )}{" "}
                      FCFA
                    </span>
                  </p>
                  {learner.status === "paused" ? (
                    <p className="mt-0.5 text-amber-800">
                      Due date frozen while paused ({frozen2ndDays ?? 30}d remaining upon return)
                    </p>
                  ) : learner.pendingCompletionDueDate ? (
                    <p className="mt-0.5 text-amber-800">
                      Due date:{" "}
                      <span className="font-mono">
                        {formatAppDate(learner.pendingCompletionDueDate)}
                      </span>
                    </p>
                  ) : null}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCompletionOpen(true)}
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-amber-600"
                    aria-hidden="true"
                  />
                  Record completion
                </Button>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Plan</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {learner.planName}
                </p>
              </div>
              {learner.status === "churn" ? (
                <>
                  <div>
                    <p className="text-xs text-slate-500">Churn Date</p>
                    <p className="mt-1 font-mono text-sm text-slate-800">
                      {formatAppDate(learner.churnedAt)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Subscription cancelled
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Time remaining</p>
                    <div className="mt-1">
                      <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-600">
                        Stopped
                      </span>
                    </div>
                  </div>
                </>
              ) : learner.status === "paused" ? (
                <>
                  <div>
                    <p className="text-xs text-slate-500">Expected return</p>
                    <p className="mt-1 font-mono text-sm text-slate-800">
                      {formatAppDate(learner.pauseUntil)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {learner.pauseDays
                        ? `${learner.pauseDays}-day scheduled pause`
                        : "Scheduled pause"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Pause status</p>
                    <div className="mt-1">
                      <span
                        className={
                          (learner.pauseDaysLeft ?? 1) <= 0
                            ? "inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono text-xs font-medium text-rose-700"
                            : "inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-medium text-amber-700"
                        }
                      >
                        {learner.pauseDaysLeft !== null &&
                        learner.pauseDaysLeft !== undefined
                          ? formatPauseCountdownLabel(learner.pauseDaysLeft)
                          : "Paused"}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-xs text-slate-500">Next payment</p>
                    <p className="mt-1 font-mono text-sm text-slate-800">
                      {formatAppDate(learner.nextPaymentDate)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {learner.nextPaymentType === "completion"
                        ? `2nd installment (Renewal: ${formatAppDate(learner.renewalDate)})`
                        : "Subscription renewal"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Time remaining</p>
                    <div className="mt-1">
                      <RenewalBadge daysLeft={learner.daysLeft} />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div
              className={
                learner.subscriptions.length > 8
                  ? "mt-5 max-h-[420px] overflow-x-auto overflow-y-auto pr-1"
                  : "mt-5 overflow-x-auto"
              }
            >
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-white text-slate-500">
                  <tr>
                    <th scope="col" className="pb-2 font-medium">
                      Plan
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Type
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Period start
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Renewal date
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Paid
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Status
                    </th>
                    <th scope="col" className="pb-2 text-right font-medium">
                      Edit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {learner.subscriptions.map((sub, idx) => {
                    const isRowCurrent = sub.isCurrent ?? idx === 0;
                    const kindLabel =
                      sub.kind === "completion"
                        ? "2nd Installment"
                        : sub.kind === "renewal"
                          ? "Renewal"
                          : "Enrollment";
                    return (
                      <tr key={sub.id}>
                        <td className="py-2.5 font-medium text-slate-800">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{sub.planName}</span>
                            {sub.cefrLevel ? (
                              <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                                {sub.cefrLevel}
                              </span>
                            ) : null}
                          </div>
                          {(sub.discountFcfa ?? 0) > 0 ? (
                            <p className="text-[11px] font-normal text-emerald-700">
                              Discount: -
                              {new Intl.NumberFormat("fr-FR").format(
                                sub.discountFcfa ?? 0
                              )}{" "}
                              FCFA
                            </p>
                          ) : null}
                        </td>
                        <td className="py-2.5 text-slate-600">{kindLabel}</td>
                        <td className="py-2.5 font-mono text-slate-600">
                          {formatAppDate(sub.startDate)}
                        </td>
                        <td className="py-2.5 font-mono text-slate-600">
                          {formatAppDate(sub.renewalDate)}
                        </td>
                        <td className="py-2.5 font-mono text-slate-700">
                          {new Intl.NumberFormat("fr-FR").format(
                            sub.amountFcfa
                          )}{" "}
                          FCFA
                        </td>
                        <td className="py-2.5">
                          <Badge
                            variant={
                              !isRowCurrent
                                ? "neutral"
                                : sub.status === "active"
                                  ? "success"
                                  : sub.status === "paused"
                                    ? "warning"
                                    : "danger"
                            }
                          >
                            {isRowCurrent
                              ? sub.status
                              : sub.isSettled
                                ? "settled"
                                : "history"}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right">
                          {canWriteLearner ? (
                            <button
                              type="button"
                              aria-label={`Edit ${kindLabel} transaction`}
                              onClick={() =>
                                setEditingTx({
                                  subscriptionId: sub.id,
                                  learnerId: learner.id,
                                  learnerName: learner.fullName,
                                  planId: sub.planId,
                                  cefrLevel: sub.cefrLevel ?? null,
                                  kind: sub.kind,
                                  startDate: sub.startDate,
                                  renewalDate: sub.renewalDate,
                                  paidAmountFcfa: sub.paidAmountFcfa,
                                  remainingAmountFcfa: sub.remainingAmountFcfa,
                                  secondPaymentDueDate: sub.secondPaymentDueDate,
                                  discountType: sub.discountType,
                                  discountValue: sub.discountValue,
                                  note: sub.note,
                                })
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </CollapsibleProfileSection>
          ) : null}

          <CollapsibleProfileSection
            title="Activity Timeline"
            summary={`${learner.events.length} ${learner.events.length === 1 ? "event" : "events"}`}
          >
            {learner.events.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No activity events recorded yet.
              </p>
            ) : (
              <ol
                className={
                  learner.events.length > 8
                    ? "mt-4 max-h-[420px] space-y-4 overflow-y-auto pr-2"
                    : "mt-4 space-y-4"
                }
              >
                {learner.events.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start justify-between gap-4 border-l-2 border-slate-200 pl-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {EVENT_TYPE_LABELS[event.type] ?? event.type}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {event.fromValue
                          ? `${formatDatesInText(event.fromValue)} → ${formatDatesInText(event.toValue)}`
                          : formatDatesInText(event.toValue)}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        By {event.actorName}
                      </p>
                    </div>
                    <time
                      dateTime={event.createdAt}
                      className="shrink-0 font-mono text-xs text-slate-400"
                    >
                      {formatAppDate(event.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </CollapsibleProfileSection>
        </div>

        <aside className="space-y-6">
          <CollapsibleProfileSection
            title="Learning Details"
            headerAction={
              canViewProgressReport ? (
                <Link
                  href={`/learners/${learner.id}/report`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Progress Report
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              ) : null
            }
          >
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <GraduationCap
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  Teacher
                </dt>
                <dd className="font-medium text-slate-800">
                  {learner.teacherName ?? "Unassigned"}
                </dd>
              </div>
              {learner.className ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Layers
                      className="h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    Class
                  </dt>
                  <dd className="font-medium text-slate-800">
                    {learner.className}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Calendar
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  Enrolled
                </dt>
                <dd className="font-mono text-xs text-slate-700">
                  {formatAppDate(learner.enrolledAt)}
                </dd>
              </div>
              {learner.status === "churn" && learner.churnedAt ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <UserX
                      className="h-4 w-4 text-rose-500"
                      aria-hidden="true"
                    />
                    Churn Date
                  </dt>
                  <dd className="font-mono text-xs font-medium text-rose-700">
                    {formatAppDate(learner.churnedAt)}
                  </dd>
                </div>
              ) : null}
              <div className="border-t border-slate-100 pt-3">
                <dt className="mb-2 inline-flex items-center gap-1.5 text-slate-500">
                  <TrendingUp
                    className="h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  Level Progress
                </dt>
                <dd className="flex flex-wrap items-center gap-1.5">
                  {levelProgression.map((lvl, idx) => {
                    const isLatest = idx === levelProgression.length - 1;
                    return (
                      <React.Fragment key={`${lvl}-${idx}`}>
                        {idx > 0 ? (
                          <ArrowRight
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span
                          className={
                            isLatest
                              ? "inline-flex items-center rounded-md border border-brand/25 bg-brand/10 px-2 py-0.5 font-mono text-xs font-semibold text-brand"
                              : "inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-medium text-slate-600"
                          }
                        >
                          {lvl}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </dd>
              </div>
            </dl>
          </CollapsibleProfileSection>

          <CollapsibleProfileSection title="Operations Notes">
            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">
              {learner.notes || "No notes added yet."}
            </p>
          </CollapsibleProfileSection>
        </aside>
      </div>

      {canWriteLearner ? (
        <LearnerFormDrawer
          open={editOpen}
          onOpenChange={setEditOpen}
          learner={learner}
          plans={plans}
          teachers={teachers}
          classes={classes}
        />
      ) : null}

      {canWriteLearner && canViewFinancials ? (
        <>
          <RenewSubscriptionDialog
            open={renewOpen}
            onOpenChange={setRenewOpen}
            learner={learner}
            plans={plans}
          />

          <RecordCompletionDialog
            open={completionOpen}
            onOpenChange={setCompletionOpen}
            learner={learner}
          />

          <EditTransactionDialog
            open={Boolean(editingTx)}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setEditingTx(null);
            }}
            transaction={editingTx}
            plans={plans}
          />
        </>
      ) : null}

      <SendEmailDialog
        open={emailOpen}
        onOpenChange={setEmailOpen}
        learner={learner}
      />

      {canWriteLearner ? (
        <>
          <PauseLearnerDialog
            open={pauseOpen}
            onOpenChange={setPauseOpen}
            learner={learner}
          />

          <ResumeLearnerDialog
            open={resumeOpen}
            onOpenChange={setResumeOpen}
            learner={learner}
          />

          <ChurnLearnerDialog
            open={churnOpen}
            onOpenChange={setChurnOpen}
            learner={learner}
          />
        </>
      ) : null}
    </div>
  );
}
