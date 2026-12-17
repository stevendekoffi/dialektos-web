import type { LearnerOverview } from "@/lib/data/types";
import { formatFcfa } from "@/lib/domain/payment-methods";
import { formatAppDate, formatRenewalLabel } from "@/lib/domain/renewal";

export interface EmailDraft {
  to: string;
  subject: string;
  body: string;
}

export function buildPaymentReminderDraft(
  learner: Pick<
    LearnerOverview,
    "fullName" | "email" | "planName" | "renewalDate" | "daysLeft"
  > & {
    nextPaymentDate?: string;
    nextPaymentType?: "completion" | "renewal";
    pendingCompletionFcfa?: number;
  }
): EmailDraft {
  const firstName = learner.fullName.trim().split(/\s+/)[0] || learner.fullName;
  const isCompletion =
    learner.nextPaymentType === "completion" ||
    (learner.pendingCompletionFcfa ?? 0) > 0;
  const targetDate = formatAppDate(
    learner.nextPaymentDate ?? learner.renewalDate
  );

  const timingNote = isCompletion
    ? learner.daysLeft < 0
      ? `second installment (${formatFcfa(learner.pendingCompletionFcfa ?? 0)}) was due on ${targetDate} (${formatRenewalLabel(learner.daysLeft).toLowerCase()})`
      : learner.daysLeft === 0
        ? `second installment (${formatFcfa(learner.pendingCompletionFcfa ?? 0)}) is due today (${targetDate})`
        : `second installment (${formatFcfa(learner.pendingCompletionFcfa ?? 0)}) is scheduled on ${targetDate} (${formatRenewalLabel(learner.daysLeft)})`
    : learner.daysLeft < 0
      ? `expired on ${targetDate} (${formatRenewalLabel(learner.daysLeft).toLowerCase()})`
      : learner.daysLeft === 0
        ? `is due for renewal today (${targetDate})`
        : `is scheduled for renewal on ${targetDate} (${formatRenewalLabel(learner.daysLeft)})`;

  const subject = isCompletion
    ? `Dialektos — Installment Payment Reminder (${learner.planName} Plan)`
    : `Dialektos — Subscription Renewal Reminder (${learner.planName} Plan)`;

  const body = isCompletion
    ? [
        `Hello ${firstName},`,
        "",
        `We hope you are enjoying your English coaching sessions with Dialektos.`,
        "",
        `This is a friendly reminder that your ${learner.planName} ${timingNote}.`,
        "",
        `To ensure uninterrupted access to your weekly calls and coaching track, please settle the remaining balance or let us know if your L&D team needs an updated invoice.`,
        "",
        `Best regards,`,
        `Dialektos Team`,
        `L&D Operations — Dialektos`,
      ].join("\n")
    : [
        `Hello ${firstName},`,
        "",
        `We hope you are enjoying your English coaching sessions with Dialektos.`,
        "",
        `This is a friendly reminder that your ${learner.planName} subscription ${timingNote}.`,
        "",
        `To ensure uninterrupted access to your weekly calls and coaching track, please confirm your renewal or let us know if your L&D team needs an updated invoice.`,
        "",
        `Best regards,`,
        `Dialektos Team`,
        `L&D Operations — Dialektos`,
      ].join("\n");

  return {
    to: learner.email,
    subject,
    body,
  };
}

export function buildPauseReturnReminderDraft(
  learner: Pick<
    LearnerOverview,
    "fullName" | "email" | "planName" | "pauseUntil" | "frozenDaysLeft" | "pauseDaysLeft"
  >
): EmailDraft {
  const firstName = learner.fullName.trim().split(/\s+/)[0] || learner.fullName;
  const returnDateText = learner.pauseUntil
    ? formatAppDate(learner.pauseUntil)
    : "soon";
  const frozenDays = learner.frozenDaysLeft ?? 0;
  const frozenPhrase =
    frozenDays > 0
      ? `Your ${frozenDays} remaining ${frozenDays === 1 ? "day" : "days"} on the ${learner.planName} plan are frozen and ready as soon as you resume.`
      : `Your ${learner.planName} subscription schedule is ready to resume whenever you return.`;

  const isDueOrPast = (learner.pauseDaysLeft ?? 0) <= 0;
  const introLine = isDueOrPast
    ? `Your scheduled pause period ended on ${returnDateText}, and we would love to welcome you back to your English coaching sessions.`
    : `This is a friendly reminder that your scheduled pause period is ending on ${returnDateText}.`;

  return {
    to: learner.email,
    subject: `Dialektos — Welcome Back & Resume Reminder (${learner.planName} Plan)`,
    body: [
      `Hello ${firstName},`,
      "",
      `We hope you are doing well!`,
      "",
      introLine,
      frozenPhrase,
      "",
      `Please reply with your preferred time slots so we can reactivate your track and book your next sessions.`,
      "",
      `Best regards,`,
      `Dialektos Team`,
      `L&D Operations — Dialektos`,
    ].join("\n"),
  };
}

export function buildCustomEmailDraft(
  learner: Pick<LearnerOverview, "fullName" | "email" | "planName">
): EmailDraft {
  const firstName = learner.fullName.trim().split(/\s+/)[0] || learner.fullName;
  return {
    to: learner.email,
    subject: `Dialektos — Update regarding your ${learner.planName} program`,
    body: `Hello ${firstName},\n\n\n\nBest regards,\nHannah Richter\nL&D Operations — Dialektos`,
  };
}

export function buildMailtoUrl(draft: EmailDraft): string {
  const params = new URLSearchParams({
    subject: draft.subject,
    body: draft.body,
  });
  // URLSearchParams encodes spaces as '+'; mailto clients expect '%20'
  const encoded = params.toString().replace(/\+/g, "%20");
  return `mailto:${encodeURIComponent(draft.to)}?${encoded}`;
}

export function buildGmailComposeUrl(draft: EmailDraft): string {
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: draft.to,
    su: draft.subject,
    body: draft.body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}
