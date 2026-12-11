import type { LearnerOverview } from "@/lib/data/types";
import { formatRenewalLabel } from "@/lib/domain/renewal";

export interface EmailDraft {
  to: string;
  subject: string;
  body: string;
}

export function buildPaymentReminderDraft(
  learner: Pick<
    LearnerOverview,
    "fullName" | "email" | "planName" | "renewalDate" | "daysLeft"
  >
): EmailDraft {
  const firstName = learner.fullName.trim().split(/\s+/)[0] || learner.fullName;
  const timingNote =
    learner.daysLeft < 0
      ? `expired on ${learner.renewalDate} (${formatRenewalLabel(learner.daysLeft).toLowerCase()})`
      : learner.daysLeft === 0
        ? `is due for renewal today (${learner.renewalDate})`
        : `is scheduled for renewal on ${learner.renewalDate} (${formatRenewalLabel(learner.daysLeft)})`;

  const subject = `Dialektos — Subscription Renewal Reminder (${learner.planName} Plan)`;
  const body = [
    `Hello ${firstName},`,
    "",
    `We hope you are enjoying your English coaching sessions with Dialektos.`,
    "",
    `This is a friendly reminder that your ${learner.planName} subscription ${timingNote}.`,
    "",
    `To ensure uninterrupted access to your weekly calls and coaching track, please confirm your renewal or let us know if your L&D team needs an updated invoice.`,
    "",
    `Best regards,`,
    `Hannah Richter`,
    `L&D Operations — Dialektos`,
  ].join("\n");

  return {
    to: learner.email,
    subject,
    body,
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
