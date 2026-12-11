import { NextRequest, NextResponse } from "next/server";
import { isStaffRole } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { getLearnerRepository } from "@/lib/data";
import {
  buildLearnersExcelBuffer,
  getLearnersExportFilename,
} from "@/lib/export/learners-excel";
import { parseLearnerFilters } from "@/lib/validation/filters";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await getCurrentUser();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isStaffRole(ctx.user.role) || !ctx.user.permissions.includes("learners:export")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawParams: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    rawParams[key] = value;
  });

  const filters = parseLearnerFilters(rawParams);
  const repo = getLearnerRepository(ctx.supabase);
  const rows = await repo.exportRows({
    q: filters.q,
    level: filters.level,
    plan: filters.plan,
    country: filters.country,
    status: filters.status,
    renewal: filters.renewal,
    sortField: filters.sortField,
    sortDir: filters.sortDir,
  });

  const buffer = await buildLearnersExcelBuffer(rows);
  const filename = getLearnersExportFilename();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Content-Length": String(buffer.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
