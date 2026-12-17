import ExcelJS from "exceljs";
import type { LearnerOverview } from "@/lib/data/types";
import { formatCefrLabel } from "@/lib/domain/cefr";
import { getCountryName } from "@/lib/domain/countries";
import { formatPhoneNumber } from "@/lib/domain/phone-codes";
import {
  formatAppDate,
  formatPauseCountdownLabel,
  formatRenewalLabel,
  getTodayIsoInParis,
} from "@/lib/domain/renewal";
import { LEARNER_STATUS_LABELS } from "@/lib/domain/status";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeExcelCell(value: string | null | undefined): string {
  if (!value) return "";
  if (FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

export async function buildLearnersExcelBuffer(
  rows: LearnerOverview[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dialektos Operations";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Learners", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Name", key: "fullName", width: 24 },
    { header: "Email", key: "email", width: 32 },
    { header: "Phone", key: "phone", width: 20 },
    { header: "Company", key: "companyName", width: 22 },
    { header: "English Level", key: "englishLevel", width: 18 },
    { header: "Subscription Plan", key: "planName", width: 18 },
    { header: "Next Payment Date", key: "nextPaymentDate", width: 17 },
    { header: "Payment Type", key: "nextPaymentType", width: 16 },
    { header: "Payment Status", key: "renewalLabel", width: 20 },
    { header: "Cycle Renewal Date", key: "renewalDate", width: 17 },
    { header: "Country", key: "country", width: 18 },
    { header: "Status", key: "status", width: 12 },
    { header: "Churn / Pause Return", key: "lifecycleDate", width: 22 },
    { header: "Teacher", key: "teacherName", width: 20 },
    { header: "Enrolled At", key: "enrolledAt", width: 16 },
    { header: "Notes", key: "notes", width: 36 },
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
    const phone = formatPhoneNumber(row.phoneCountryCode, row.phoneNumber);
    const paymentStatusLabel =
      row.status === "churn"
        ? `Churned ${row.churnedAt ? formatAppDate(row.churnedAt) : ""}`.trim()
        : row.status === "paused"
          ? row.pauseDaysLeft !== null && row.pauseDaysLeft !== undefined
            ? formatPauseCountdownLabel(row.pauseDaysLeft)
            : `Paused (${row.frozenDaysLeft ?? row.daysLeft}d frozen)`
          : formatRenewalLabel(row.daysLeft);
    const lifecycleDate =
      row.status === "churn" && row.churnedAt
        ? `Churned: ${formatAppDate(row.churnedAt)}`
        : row.status === "paused" && row.pauseUntil
          ? `Return: ${formatAppDate(row.pauseUntil)}`
          : "";

    sheet.addRow({
      fullName: sanitizeExcelCell(row.fullName),
      email: sanitizeExcelCell(row.email),
      phone: sanitizeExcelCell(phone),
      companyName: sanitizeExcelCell(row.companyName ?? ""),
      englishLevel: formatCefrLabel(row.englishLevel),
      planName: sanitizeExcelCell(row.planName),
      nextPaymentDate:
        row.status === "churn" ? "—" : formatAppDate(row.nextPaymentDate),
      nextPaymentType:
        row.status === "churn"
          ? "Cancelled"
          : row.status === "paused"
            ? "Frozen"
            : row.nextPaymentType === "completion"
              ? "2nd Installment"
              : "Renewal",
      renewalLabel: paymentStatusLabel,
      renewalDate: formatAppDate(row.renewalDate),
      country: `${getCountryName(row.countryCode)} (${row.countryCode})`,
      status: LEARNER_STATUS_LABELS[row.status],
      lifecycleDate,
      teacherName: sanitizeExcelCell(row.teacherName ?? ""),
      enrolledAt: formatAppDate(row.enrolledAt),
      notes: sanitizeExcelCell(row.notes),
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function getLearnersExportFilename(now: Date = new Date()): string {
  return `dialektos-learners-${getTodayIsoInParis(now)}.xlsx`;
}
