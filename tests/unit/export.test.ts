import { describe, expect, it } from "vitest";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createSeedStore } from "@/lib/data/mock/seed";
import {
  buildLearnersExcelBuffer,
  sanitizeExcelCell,
} from "@/lib/export/learners-excel";

describe("Excel export security and generation", () => {
  it("neutralizes spreadsheet formula injection prefixes", () => {
    expect(sanitizeExcelCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeExcelCell("+1+2")).toBe("'+1+2");
    expect(sanitizeExcelCell("-2+3")).toBe("'-2+3");
    expect(sanitizeExcelCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeExcelCell("Alejandro Morales")).toBe("Alejandro Morales");
    expect(sanitizeExcelCell(null)).toBe("");
  });

  it("generates a non-empty .xlsx buffer", async () => {
    const repo = createMockLearnerRepository(createSeedStore());
    const rows = await repo.exportRows({
      q: "bbva",
      sortField: "name",
      sortDir: "asc",
    });
    const buffer = await buildLearnersExcelBuffer(rows);

    expect(buffer.byteLength).toBeGreaterThan(1000);
    // XLSX files start with PK zip signature
    expect(buffer.subarray(0, 2).toString("utf8")).toBe("PK");
  });
});
