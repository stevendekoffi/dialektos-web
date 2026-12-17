import { describe, expect, it } from "vitest";
import {
  buildCustomEmailDraft,
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildPauseReturnReminderDraft,
  buildPaymentReminderDraft,
} from "@/lib/email/learner-mail";

describe("learner email helpers", () => {
  const sampleLearner = {
    fullName: "Alejandro Morales",
    email: "a.morales@bbva-corp.es",
    planName: "CEP",
    renewalDate: "2026-12-13",
    daysLeft: 3,
  };

  it("builds a personalized payment reminder draft with name, plan, and MMM DD, YYYY date", () => {
    const draft = buildPaymentReminderDraft(sampleLearner);

    expect(draft.to).toBe("a.morales@bbva-corp.es");
    expect(draft.subject).toContain("CEP");
    expect(draft.body).toContain("Hello Alejandro,");
    expect(draft.body).toContain("Dec 13, 2026");
    expect(draft.body).toContain("3 days left");

    const completionDraft = buildPaymentReminderDraft({
      ...sampleLearner,
      nextPaymentDate: "2027-01-11",
      nextPaymentType: "completion",
      pendingCompletionFcfa: 100000,
      daysLeft: -2,
    });
    expect(completionDraft.subject).toContain("Installment");
    expect(completionDraft.body).toContain("Jan 11, 2027");
    expect(completionDraft.body).toContain("100");
    expect(completionDraft.body).toContain("expired -2 days");
  });

  it("builds valid mailto and Gmail compose URLs", () => {
    const draft = buildCustomEmailDraft(sampleLearner);
    const mailto = buildMailtoUrl(draft);
    const gmail = buildGmailComposeUrl(draft);

    expect(mailto.startsWith("mailto:a.morales%40bbva-corp.es?")).toBe(true);
    expect(mailto).toContain("subject=");
    expect(mailto).not.toContain("+");
    expect(gmail).toContain("https://mail.google.com/mail/?view=cm");
    expect(gmail).toContain("to=a.morales%40bbva-corp.es");
  });

  it("builds a personalized pause return reminder draft with return date and frozen days", () => {
    const draft = buildPauseReturnReminderDraft({
      fullName: "Nadia Mansour",
      email: "nadia@example.com",
      planName: "Booster+",
      pauseUntil: "2026-12-30",
      frozenDaysLeft: 20,
      pauseDaysLeft: 0,
    });

    expect(draft.to).toBe("nadia@example.com");
    expect(draft.subject).toContain("Resume Reminder");
    expect(draft.body).toContain("Hello Nadia,");
    expect(draft.body).toContain("Dec 30, 2026");
    expect(draft.body).toContain("20 remaining days");
  });
});
