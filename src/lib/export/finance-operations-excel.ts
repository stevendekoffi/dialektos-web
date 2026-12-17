import ExcelJS from "exceljs";
import type { FinanceOperationEntry } from "@/lib/data/types";
import { sanitizeExcelCell } from "@/lib/export/learners-excel";
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";

export async function buildFinanceOperationsExcelBuffer(
  rows: FinanceOperationEntry[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dialektos Finance Operations";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Finance Operations", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Date", key: "entryDate", width: 16 },
    { header: "Type", key: "flow", width: 14 },
    { header: "Category", key: "category", width: 22 },
    { header: "Client / Vendor", key: "counterparty", width: 26 },
    { header: "Payment Method", key: "paymentMethod", width: 18 },
    { header: "Amount (FCFA)", key: "amountFcfa", width: 18 },
    { header: "Note", key: "note", width: 38 },
    { header: "Recorded By", key: "createdByName", width: 22 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0B1F4D" },
  };
  headerRow.height = 24;
  headerRow.alignment = { vertical: "middle" };

  for (const row of rows) {
    sheet.addRow({
      entryDate: formatAppDate(row.entryDate),
      flow: row.flow === "income" ? "Income" : "Expense",
      category: sanitizeExcelCell(row.category),
      counterparty: sanitizeExcelCell(row.counterparty),
      paymentMethod: sanitizeExcelCell(row.paymentMethod),
      amountFcfa: row.flow === "expense" ? -row.amountFcfa : row.amountFcfa,
      note: sanitizeExcelCell(row.note),
      createdByName: sanitizeExcelCell(row.createdByName),
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function getFinanceOperationsExportFilename(
  now: Date = new Date()
): string {
  return `dialektos-finance-operations-${getTodayIsoInParis(now)}.xlsx`;
}
