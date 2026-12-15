import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match every route except Next.js internals and standard metadata files.
     * Avoid greedy extension skips so /api/* or dynamic routes cannot be bypassed.
     */
    "/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$|apple-icon$|sitemap\\.xml$|robots\\.txt$).*)",
  ],
};
