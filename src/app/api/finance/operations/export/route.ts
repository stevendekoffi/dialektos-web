import { NextResponse } from "next/server";
import { isStaffRole } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { getFinanceOperationsRepository } from "@/lib/data";
import {
  buildFinanceOperationsExcelBuffer,
  getFinanceOperationsExportFilename,
} from "@/lib/export/finance-operations-excel";
import { parseFinanceOperationsFilters } from "@/lib/validation/finance";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getCurrentUser();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (
    !isStaffRole(ctx.user.role) ||
    !ctx.user.permissions.includes("finance_ops:export")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const raw: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    raw[key] = value;
  });

  const filters = parseFinanceOperationsFilters(raw);
  const repo = getFinanceOperationsRepository(ctx.supabase);
  const rows = await repo.exportRows({
    year: filters.year,
    month: filters.month,
    from: filters.from,
    to: filters.to,
    flow: filters.flow,
    category: filters.category,
    q: filters.q,
    sortField: filters.sortField,
    sortDir: filters.sortDir,
  });

  const buffer = await buildFinanceOperationsExcelBuffer(rows);
  const filename = getFinanceOperationsExportFilename();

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
