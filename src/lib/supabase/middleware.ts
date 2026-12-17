import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import {
  getDefaultRouteForRole,
  isPathAllowedForRole,
  isPublicAuthPath,
  isStaffRole,
  safeNextPath,
  type AppRole,
} from "@/lib/auth/paths";
import {
  canAccessFinanceOperations,
  getFirstAllowedStaffPath,
  isStaffPathAllowed,
  resolveEffectivePermissions,
} from "@/lib/auth/permissions";

function withCookies(source: NextResponse, target: NextResponse): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/auth/callback")) {
    return supabaseResponse;
  }

  if (!user) {
    if (isPublicAuthPath(pathname)) {
      return supabaseResponse;
    }

    if (pathname.startsWith("/api/")) {
      return withCookies(
        supabaseResponse,
        NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      );
    }

    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const targetNext = safeNextPath(`${pathname}${search}`, "/learners");
    if (targetNext && targetNext !== "/") {
      loginUrl.searchParams.set("next", targetNext);
    }
    return withCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, permissions")
    .eq("id", user.id)
    .maybeSingle();

  const role: AppRole = profile?.role ?? "learner";
  const explicitPermissions = profile?.permissions ?? null;
  const defaultRoute = isStaffRole(role)
    ? getFirstAllowedStaffPath(role, explicitPermissions)
    : getDefaultRouteForRole(role);

  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/forgot-password"
  ) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = defaultRoute;
    targetUrl.search = "";
    return withCookies(supabaseResponse, NextResponse.redirect(targetUrl));
  }

  if (!isPathAllowedForRole(pathname, role)) {
    if (pathname.startsWith("/api/")) {
      return withCookies(
        supabaseResponse,
        NextResponse.json({ error: "Forbidden" }, { status: 403 })
      );
    }

    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = defaultRoute;
    targetUrl.search = "";
    return withCookies(supabaseResponse, NextResponse.redirect(targetUrl));
  }

  if (isStaffRole(role)) {
    if (!isStaffPathAllowed(role, explicitPermissions, pathname)) {
      if (pathname.startsWith("/api/")) {
        return withCookies(
          supabaseResponse,
          NextResponse.json({ error: "Forbidden" }, { status: 403 })
        );
      }

      const effectivePerms = resolveEffectivePermissions(
        role,
        explicitPermissions
      );
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname =
        (pathname === "/finance" || pathname.startsWith("/finance/")) &&
        canAccessFinanceOperations(effectivePerms)
          ? "/finance/operations"
          : defaultRoute;
      targetUrl.search = "";
      return withCookies(supabaseResponse, NextResponse.redirect(targetUrl));
    }
  }

  return supabaseResponse;
}
