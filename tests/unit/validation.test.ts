import { describe, expect, it } from "vitest";
import {
  buildLearnerQueryString,
  parseLearnerFilters,
} from "@/lib/validation/filters";
import { getCountryName, COUNTRIES } from "@/lib/domain/countries";
import { learnerFormSchema, learnerRenewSchema } from "@/lib/validation/learner";

describe("filter searchParams parsing", () => {
  it("returns safe defaults for empty or invalid parameters", () => {
    const parsed = parseLearnerFilters({
      level: "INVALID",
      status: "unknown",
      country: "123",
      page: "-5",
      size: "99",
      sort: "bogus.weird",
    });

    expect(parsed).toEqual({
      q: "",
      level: undefined,
      plan: undefined,
      country: undefined,
      status: "active",
      renewal: undefined,
      sortField: "enrolled_at",
      sortDir: "desc",
      page: 1,
      size: 10,
    });

    expect(parseLearnerFilters({ status: "all" }).status).toBeUndefined();
  });

  it("parses valid filter params and serializes query strings cleanly", () => {
    const parsed = parseLearnerFilters({
      q: "  morales ",
      level: "B2",
      plan: "cep",
      country: "es",
      status: "all",
      renewal: "urgent",
      sort: "days_left.desc",
      page: "2",
      size: "25",
    });

    expect(parsed).toEqual({
      q: "morales",
      level: "B2",
      plan: "cep",
      country: "ES",
      status: undefined,
      renewal: "urgent",
      sortField: "days_left",
      sortDir: "desc",
      page: 2,
      size: 25,
    });

    expect(buildLearnerQueryString(parsed)).toBe(
      "?q=morales&level=B2&plan=cep&country=ES&status=all&renewal=urgent&sort=days_left.desc&page=2&size=25"
    );
  });
});

describe("learnerFormSchema", () => {
  it("validates and normalizes valid learner data", () => {
    const res = learnerFormSchema.safeParse({
      fullName: "  Alejandro Morales  ",
      email: "  A.Morales@BBVA-Corp.es ",
      englishLevel: "B2",
      planId: "plan-executive",
      countryCode: "es",
      status: "active",
      renewalDate: "2026-12-20",
      notes: "Executive track",
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.fullName).toBe("Alejandro Morales");
      expect(res.data.email).toBe("a.morales@bbva-corp.es");
      expect(res.data.countryCode).toBe("ES");
    }
  });

  it("rejects invalid emails and malformed dates", () => {
    const res = learnerFormSchema.safeParse({
      fullName: "A",
      email: "not-an-email",
      englishLevel: "B2",
      planId: "plan-cep",
      countryCode: "ES",
      status: "active",
      renewalDate: "12/20/2026",
    });

    expect(res.success).toBe(false);
  });
});

describe("learnerRenewSchema & countries", () => {
  it("validates custom renewal durations and plans", () => {
    expect(
      learnerRenewSchema.safeParse({
        id: "lrn-01",
        planId: "plan-booster-plus",
        days: "90",
        note: "Quarterly PO",
      }).success
    ).toBe(true);

    expect(
      learnerRenewSchema.safeParse({
        id: "lrn-01",
        days: 0,
      }).success
    ).toBe(false);
  });

  it("includes comprehensive African, European, Francophone, and US countries", () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(190);
    expect(getCountryName("SN")).toBe("Senegal");
    expect(getCountryName("CI")).toBe("Côte d'Ivoire");
    expect(getCountryName("MA")).toBe("Morocco");
    expect(getCountryName("NG")).toBe("Nigeria");
    expect(getCountryName("FR")).toBe("France");
    expect(getCountryName("US")).toBe("United States");
  });
});
