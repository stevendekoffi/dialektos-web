import { describe, expect, it } from "vitest";
import { CEFR_LEVELS, buildLevelProgression, formatCefrLabel } from "@/lib/domain/cefr";
import { parseUserDateToIso } from "@/components/ui/date-input";
import {
  computeDiscountBreakdown,
  getDefaultFirstInstallmentFcfa,
} from "@/lib/domain/payment-methods";
import {
  addDaysToIso,
  formatAppDate,
  formatDatesInText,
  formatPauseCountdownLabel,
  formatRenewalLabel,
  getDaysLeft,
  getDefaultInstallmentDelayDays,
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

    expect(formatPauseCountdownLabel(14)).toBe("Paused · 14 days left");
    expect(formatPauseCountdownLabel(1)).toBe("Paused · 1 day left");
    expect(formatPauseCountdownLabel(0)).toBe("Return due today");
    expect(formatPauseCountdownLabel(-2)).toBe("Return due -2 days");
  });
});

describe("cefr domain logic", () => {
  it("harmonizes CEFR levels to A1, A2, B1, B1+, B2, C1 without C2", () => {
    expect(CEFR_LEVELS).toEqual(["A1", "A2", "B1", "B1+", "B2", "C1"]);
    expect(formatCefrLabel("A1")).toBe("A1 Beginner");
    expect(formatCefrLabel("A2")).toBe("A2 Elementary");
    expect(formatCefrLabel("B1")).toBe("B1 Intermediate");
    expect(formatCefrLabel("B1+")).toBe("B1+ Intermediate+");
    expect(formatCefrLabel("B2")).toBe("B2 Upper-Int");
    expect(formatCefrLabel("C1")).toBe("C1 Advanced");
  });

  it("computes fixed and percentage discounts cleanly", () => {
    expect(computeDiscountBreakdown(210000, "none", 50000)).toEqual({
      discountFcfa: 0,
      netPriceFcfa: 210000,
    });
    expect(computeDiscountBreakdown(210000, "fixed", 25000)).toEqual({
      discountFcfa: 25000,
      netPriceFcfa: 185000,
    });
    expect(computeDiscountBreakdown(210000, "percent", 10)).toEqual({
      discountFcfa: 21000,
      netPriceFcfa: 189000,
    });
  });

  it("builds chronological CEFR level progression trail cleanly", () => {
    expect(buildLevelProgression("B1", [])).toEqual(["B1"]);

    expect(
      buildLevelProgression("B2", [
        {
          type: "level_change",
          fromValue: "B1+",
          toValue: "B2",
          createdAt: "2026-11-01T10:00:00Z",
        },
        {
          type: "note",
          fromValue: null,
          toValue: "Renewed",
          createdAt: "2026-11-01T10:05:00Z",
        },
        {
          type: "level_change",
          fromValue: "B1",
          toValue: "B1+",
          createdAt: "2026-08-01T10:00:00Z",
        },
      ])
    ).toEqual(["B1", "B1+", "B2"]);

    // Backfilling middle subscription CEFR level (Ariane Honfozo scenario)
    expect(
      buildLevelProgression(
        "B2",
        [
          {
            type: "level_change",
            fromValue: "B1",
            toValue: "B2",
            createdAt: "2026-12-10T10:00:00Z",
          },
        ],
        [
          {
            startDate: "2026-03-23",
            cefrLevel: null,
            createdAt: "2026-03-23T10:00:00Z",
          },
          {
            startDate: "2026-06-26",
            cefrLevel: "B1+",
            createdAt: "2026-06-26T10:00:00Z",
          },
          {
            startDate: "2026-12-10",
            cefrLevel: null,
            createdAt: "2026-12-10T10:00:00Z",
          },
        ]
      )
    ).toEqual(["B1", "B1+", "B2"]);
  });
});

describe("app date formatting and installment defaults", () => {
  it("formats dates consistently as MMM DD, YYYY", () => {
    expect(formatAppDate("2026-12-05")).toBe("Dec 05, 2026");
    expect(formatAppDate("2026-03-18T09:00:00.000Z")).toBe("Mar 18, 2026");
    expect(formatAppDate(null)).toBe("—");
    expect(
      formatDatesInText("2027-01-12 (+90 days — renewed from 2026-10-14)")
    ).toBe("Jan 12, 2027 (+90 days — renewed from Oct 14, 2026)");

    expect(parseUserDateToIso("Dec 05, 2026")).toBe("2026-12-05");
    expect(parseUserDateToIso("dec 5 2026")).toBe("2026-12-05");
    expect(parseUserDateToIso("12 - 05 - 2026")).toBe("2026-12-05");
    expect(parseUserDateToIso("2026-12-05")).toBe("2026-12-05");
    expect(parseUserDateToIso("Feb 30, 2026")).toBeNull();
  });

  it("computes cycle dates and plan installment defaults", () => {
    expect(addDaysToIso("2026-12-12", 90)).toBe("2027-03-12");
    expect(getDefaultInstallmentDelayDays(90)).toBe(30);
    expect(getDefaultInstallmentDelayDays(365)).toBe(30);

    expect(
      getDefaultFirstInstallmentFcfa({
        slug: "booster-plus",
        name: "Booster+",
        priceAmount: 210000,
      })
    ).toBe(110000);
    expect(
      getDefaultFirstInstallmentFcfa({
        slug: "booster",
        name: "Booster",
        priceAmount: 165000,
      })
    ).toBe(100000);
    expect(
      getDefaultFirstInstallmentFcfa({
        slug: "cep",
        name: "CEP",
        priceAmount: 250000,
      })
    ).toBe(125000);
  });
});
