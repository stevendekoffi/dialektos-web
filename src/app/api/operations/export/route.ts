import { NextResponse } from "next/server";
import { isStaffRole } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { getOperationsRepository } from "@/lib/data";
import {
  buildOperationsExcelBuffer,
  getOperationsExportFilename,
} from "@/lib/export/operations-excel";
import { parseOperationFilters } from "@/lib/validation/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getCurrentUser();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (
    !isStaffRole(ctx.user.role) ||
    !ctx.user.permissions.includes("operations:export")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const raw: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    raw[key] = value;
  });

  const filters = parseOperationFilters(raw);
  const repo = getOperationsRepository(ctx.supabase);
  const rows = await repo.exportRows({
    year: filters.year,
    month: filters.month,
    from: filters.from,
    to: filters.to,
    q: filters.q,
    teacherId: filters.teacherId,
    learnerId: filters.learnerId,
    taskType: filters.taskType,
    callSubtype: filters.callSubtype,
    level: filters.level,
    sortField: filters.sortField,
    sortDir: filters.sortDir,
  });

  const buffer = await buildOperationsExcelBuffer(rows);
  const filename = getOperationsExportFilename();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
