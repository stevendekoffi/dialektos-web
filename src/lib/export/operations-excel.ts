import ExcelJS from "exceljs";
import type { ActionReport } from "@/lib/data/types";
import {
  ACTION_TASK_LABELS,
  CALL_SUBTYPE_LABELS,
  formatScoreValue,
} from "@/lib/domain/operations";
import { formatAppDate, getTodayIsoInParis } from "@/lib/domain/renewal";
import { sanitizeExcelCell } from "@/lib/export/learners-excel";

export async function buildOperationsExcelBuffer(
  rows: ActionReport[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dialektos Operations";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Actions Report", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Date", key: "actionDate", width: 15 },
    { header: "Task", key: "taskType", width: 18 },
    { header: "Call Type", key: "callSubtype", width: 14 },
    { header: "Owner", key: "teacherName", width: 22 },
    { header: "Participant", key: "participantLabel", width: 24 },
    { header: "Level", key: "cefrLevel", width: 10 },
    { header: "Topic / Comment", key: "topicComment", width: 34 },
    { header: "Grammar & Accuracy", key: "grammarScore", width: 18 },
    { header: "Lexical Resource", key: "lexicalScore", width: 16 },
    { header: "Pronunciation", key: "pronunciationScore", width: 14 },
    { header: "Fluency & Flow", key: "fluencyScore", width: 15 },
    { header: "Dictation", key: "dictationScore", width: 12 },
    {
      header: "Reading & Pronunciation",
      key: "readingPronunciationScore",
      width: 22,
    },
    { header: "Score", key: "totalScore", width: 10 },
    { header: "Out Of", key: "maxScore", width: 10 },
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
      actionDate: formatAppDate(row.actionDate),
      taskType: ACTION_TASK_LABELS[row.taskType],
      callSubtype: row.callSubtype ? CALL_SUBTYPE_LABELS[row.callSubtype] : "",
      teacherName: sanitizeExcelCell(row.teacherName),
      participantLabel: sanitizeExcelCell(row.participantLabel),
      cefrLevel: row.cefrLevel ?? "",
      topicComment: sanitizeExcelCell(row.topicComment),
      grammarScore:
        row.grammarScore !== null ? formatScoreValue(row.grammarScore) : "",
      lexicalScore:
        row.lexicalScore !== null ? formatScoreValue(row.lexicalScore) : "",
      pronunciationScore:
        row.pronunciationScore !== null
          ? formatScoreValue(row.pronunciationScore)
          : "",
      fluencyScore:
        row.fluencyScore !== null ? formatScoreValue(row.fluencyScore) : "",
      dictationScore:
        row.dictationScore !== null ? formatScoreValue(row.dictationScore) : "",
      readingPronunciationScore:
        row.readingPronunciationScore !== null
          ? formatScoreValue(row.readingPronunciationScore)
          : "",
      totalScore:
        row.totalScore !== null ? formatScoreValue(row.totalScore) : "",
      maxScore: row.maxScore !== null ? `/${row.maxScore}` : "",
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function getOperationsExportFilename(now: Date = new Date()): string {
  return `dialektos-actions-report-${getTodayIsoInParis(now)}.xlsx`;
}
