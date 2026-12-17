import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  financeOperationFormSchema,
  parseFinanceFilters,
  parseFinanceOperationsFilters,
} from "@/lib/validation/finance";
import { createMockFinanceOperationsRepository } from "@/lib/data/mock/finance-operations-repository";
import { createMockFinanceRepository } from "@/lib/data/mock/finance-repository";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { buildFinanceOperationsExcelBuffer } from "@/lib/export/finance-operations-excel";
import { getTodayIsoInParis } from "@/lib/domain/renewal";

describe("Finance Operations validation, repository, dashboard consolidation & export", () => {
  beforeEach(() => {
    delete (globalThis as { __dialektosMockStore?: unknown }).__dialektosMockStore;
  });

  it("validates Finance Operations form inputs cleanly", () => {
    const valid = financeOperationFormSchema.safeParse({
      flow: "income",
      category: "Translation",
      amountFcfa: 45000,
      entryDate: "2026-12-17",
      counterparty: "Orange MEA",
      paymentMethod: "Wave",
      note: "Legal contract translation",
    });
    expect(valid.success).toBe(true);

    const invalidAmount = financeOperationFormSchema.safeParse({
      flow: "expense",
      category: "Rent",
      amountFcfa: 0,
      entryDate: "2026-12-17",
    });
    expect(invalidAmount.success).toBe(false);

    const missingCategory = financeOperationFormSchema.safeParse({
      flow: "expense",
      category: "   ",
      amountFcfa: 25000,
      entryDate: "2026-12-17",
    });
    expect(missingCategory.success).toBe(false);
  });

  it("parses Finance Operations URL filters across year, month, flow, and range", () => {
    const ref = new Date("2026-12-17T10:00:00Z");
    const def = parseFinanceOperationsFilters({}, ref);
    expect(def.month).toBe("2026-12");
    expect(def.year).toBe("2026");
    expect(def.from).toBe("2026-12-01");
    expect(def.to).toBe("2026-12-31");

    const allYear = parseFinanceOperationsFilters(
      { year: "2026", month: "all", flow: "expense", category: "Internet" },
      ref
    );
    expect(allYear.from).toBe("2026-01-01");
    expect(allYear.to).toBe("2026-12-31");
    expect(allYear.flow).toBe("expense");
    expect(allYear.category).toBe("Internet");
  });

  it("creates, updates, filters, deletes Finance Operations entries without mixing learner subscriptions", async () => {
    const learnerRepo = createMockLearnerRepository();
    const finOpsRepo = createMockFinanceOperationsRepository();
    const todayIso = getTodayIsoInParis();
    const month = todayIso.slice(0, 7);

    const plans = await learnerRepo.listPlans();
    const boosterPlus = plans.find((p) => p.name === "Booster+") ?? plans[0];

    // Add a learner enrollment so we can assert Fin Ops stays isolated from learner subscriptions.
    await learnerRepo.create({
      fullName: "Sub Learner",
      email: "sub.learner@example.com",
      phoneCountryCode: "+225",
      phoneNumber: "0700000001",
      englishLevel: "B1",
      status: "active",
      planId: boosterPlus.id,
      enrolledAt: todayIso,
      renewalDate: "2027-01-16",
      countryCode: "CI",
      companyName: "Dialektos",
      paymentMode: "full",
    });

    const income = await finOpsRepo.create(
      {
        flow: "income",
        category: "Translation",
        amountFcfa: 60000,
        entryDate: todayIso,
        counterparty: "Acme Legal",
        paymentMethod: "Wave",
        note: "NDA pack",
      },
      "Steven De Koffi"
    );
    const expense = await finOpsRepo.create(
      {
        flow: "expense",
        category: "Internet",
        amountFcfa: 35000,
        entryDate: todayIso,
        counterparty: "Orange Fiber",
        paymentMethod: "OM",
        note: "Office fiber",
      },
      "Ops Agent"
    );

    const listAll = await finOpsRepo.list(
      parseFinanceOperationsFilters({ month })
    );
    expect(listAll.items.map((item) => item.id)).toContain(income.id);
    expect(listAll.items.map((item) => item.id)).toContain(expense.id);
    expect(listAll.total).toBe(2); // Does not include learner subscription
    expect(listAll.incomeTotalFcfa).toBe(60000);
    expect(listAll.expenseTotalFcfa).toBe(35000);
    expect(listAll.categories).toEqual(["Internet", "Translation"]);

    const updated = await finOpsRepo.update(expense.id, { amountFcfa: 40000 });
    expect(updated.amountFcfa).toBe(40000);

    const searchBooks = await finOpsRepo.list(
      parseFinanceOperationsFilters({ month, q: "Acme" })
    );
    expect(searchBooks.items).toHaveLength(1);
    expect(searchBooks.items[0].category).toBe("Translation");

    await finOpsRepo.remove(expense.id);
    const afterRemove = await finOpsRepo.list(
      parseFinanceOperationsFilters({ month })
    );
    expect(afterRemove.total).toBe(1);
    expect(afterRemove.expenseTotalFcfa).toBe(0);
  });

  it("rolls Other Income into Finance Dashboard revenue & supports other_income filter and expenses/net cashflow", async () => {
    const learnerRepo = createMockLearnerRepository();
    const finOpsRepo = createMockFinanceOperationsRepository();
    const financeRepo = createMockFinanceRepository();
    const todayIso = getTodayIsoInParis();
    const month = todayIso.slice(0, 7);

    const plans = await learnerRepo.listPlans();
    const booster = plans.find((p) => p.name === "Booster") ?? plans[0];

    await learnerRepo.create({
      fullName: "Koffi Student",
      email: "koffi.student@example.com",
      phoneCountryCode: "+225",
      phoneNumber: "0700000002",
      englishLevel: "A2",
      status: "active",
      planId: booster.id,
      enrolledAt: todayIso,
      renewalDate: "2027-01-16",
      countryCode: "CI",
      companyName: "MTN",
      paymentMode: "full",
    });

    await finOpsRepo.create({
      flow: "income",
      category: "Books",
      amountFcfa: 50000,
      entryDate: todayIso,
      counterparty: "Direct Sale",
      paymentMethod: "Cash",
    });
    await finOpsRepo.create({
      flow: "expense",
      category: "Rent",
      amountFcfa: 80000,
      entryDate: todayIso,
      counterparty: "Landlord",
      paymentMethod: "Bank Transfer",
    });

    const summaryAll = await financeRepo.getSummary(
      parseFinanceFilters({ month })
    );
    expect(summaryAll.enrollmentRevenue).toBeGreaterThan(0);
    expect(summaryAll.otherIncomeRevenue).toBe(50000);
    expect(summaryAll.otherIncomeCount).toBe(1);
    expect(summaryAll.totalRevenue).toBe(
      summaryAll.enrollmentRevenue +
        summaryAll.renewalRevenue +
        summaryAll.completionRevenue +
        50000
    );
    expect(summaryAll.expenseTotalFcfa).toBe(80000);
    expect(summaryAll.expenseCount).toBe(1);
    expect(summaryAll.netCashflowFcfa).toBe(summaryAll.totalRevenue - 80000);
    expect(
      summaryAll.transactions.some((tx) => tx.kind === "other_income")
    ).toBe(true);
    expect(
      summaryAll.planBreakdown.some((row) => row.planName === "Other Income")
    ).toBe(true);

    // Filtering by type=other_income shows only Other Income transactions.
    const summaryOtherOnly = await financeRepo.getSummary(
      parseFinanceFilters({ month, type: "other_income" })
    );
    expect(summaryOtherOnly.transactions).toHaveLength(1);
    expect(summaryOtherOnly.transactions[0].kind).toBe("other_income");

    // Filtering by a specific subscription plan excludes Other Income rows.
    const summaryPlanOnly = await financeRepo.getSummary(
      parseFinanceFilters({ month, plan: "Booster" })
    );
    expect(
      summaryPlanOnly.transactions.every((tx) => tx.kind !== "other_income")
    ).toBe(true);
  });

  it("exports Finance Operations entries to Excel and neutralizes formula injection", async () => {
    const buffer = await buildFinanceOperationsExcelBuffer([
      {
        id: "op-1",
        flow: "income",
        category: "Custom",
        amountFcfa: 15000,
        entryDate: "2026-12-17",
        counterparty: "=CMD|'/C calc'!A0",
        paymentMethod: "Cash",
        note: "+SUM(A1:A2)",
        createdByName: "Admin",
        createdAt: "2026-12-17T08:00:00Z",
        updatedAt: "2026-12-17T08:00:00Z",
      },
      {
        id: "op-2",
        flow: "expense",
        category: "Utility",
        amountFcfa: 12000,
        entryDate: "2026-12-17",
        counterparty: "CIE",
        paymentMethod: "OM",
        note: "Electricity",
        createdByName: "Admin",
        createdAt: "2026-12-17T09:00:00Z",
        updatedAt: "2026-12-17T09:00:00Z",
      },
    ]);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.getWorksheet("Finance Operations");
    expect(sheet).toBeDefined();
    expect(sheet?.getRow(2).getCell(4).value).toBe("'=CMD|'/C calc'!A0");
    expect(sheet?.getRow(2).getCell(6).value).toBe(15000);
    expect(sheet?.getRow(2).getCell(7).value).toBe("'+SUM(A1:A2)");
    expect(sheet?.getRow(3).getCell(6).value).toBe(-12000);
  });
});
