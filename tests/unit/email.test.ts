import { describe, expect, it } from "vitest";
import {
  buildCustomEmailDraft,
  buildGmailComposeUrl,
  buildMailtoUrl,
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

  it("builds a personalized payment reminder draft with name, plan, and renewal date", () => {
    const draft = buildPaymentReminderDraft(sampleLearner);

    expect(draft.to).toBe("a.morales@bbva-corp.es");
    expect(draft.subject).toContain("CEP");
    expect(draft.body).toContain("Hello Alejandro,");
    expect(draft.body).toContain("2026-12-13");
    expect(draft.body).toContain("3 days left");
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
});
