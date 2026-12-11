import { describe, expect, it } from "vitest";
import { formatCefrLabel } from "@/lib/domain/cefr";
import {
  formatRenewalLabel,
  getDaysLeft,
  getRenewalUrgency,
} from "@/lib/domain/renewal";

describe("renewal domain logic", () => {
  it("computes exact calendar days in Europe/Paris", () => {
    const ref = new Date("2026-12-08T20:00:00Z"); // 21:00 in Paris on 2026-12-08
    expect(getDaysLeft("2026-12-11", ref)).toBe(3);
    expect(getDaysLeft("2026-12-08", ref)).toBe(0);
    expect(getDaysLeft("2026-12-06", ref)).toBe(-2);
  });

  it("classifies urgency accurately", () => {
    expect(getRenewalUrgency(-2)).toBe("overdue");
    expect(getRenewalUrgency(0)).toBe("urgent");
    expect(getRenewalUrgency(1)).toBe("urgent");
    expect(getRenewalUrgency(7)).toBe("urgent");
    expect(getRenewalUrgency(8)).toBe("normal");
    expect(getRenewalUrgency(26)).toBe("normal");
  });

  it("formats singular, plural, zero, and overdue renewal labels", () => {
    expect(formatRenewalLabel(-10)).toBe("Expired -10 days");
    expect(formatRenewalLabel(-2)).toBe("Expired -2 days");
    expect(formatRenewalLabel(-1)).toBe("Expired -1 day");
    expect(formatRenewalLabel(0)).toBe("0 days left");
    expect(formatRenewalLabel(1)).toBe("1 day left");
    expect(formatRenewalLabel(3)).toBe("3 days left");
    expect(formatRenewalLabel(18)).toBe("18 days left");
  });
});

describe("cefr domain logic", () => {
  it("formats CEFR badges to match UI specification", () => {
    expect(formatCefrLabel("A1")).toBe("A1 Beginner");
    expect(formatCefrLabel("A2")).toBe("A2 Elementary");
    expect(formatCefrLabel("B1")).toBe("B1 Intermediate");
    expect(formatCefrLabel("B2")).toBe("B2 Upper-Int");
    expect(formatCefrLabel("C1")).toBe("C1 Advanced");
    expect(formatCefrLabel("C2")).toBe("C2 Proficient");
  });
});
