"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, Settings, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AppRole } from "@/lib/auth/paths";
import {
  canAccessFinanceOperations,
  type AppPermission,
} from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";

const NAV_LINKS: ReadonlyArray<{
  href: string;
  label: string;
  permission: AppPermission;
}> = [
  { href: "/learners", label: "Learners", permission: "learners:read" },
  { href: "/teachers", label: "Teachers", permission: "teachers:read" },
  { href: "/operations", label: "Operations", permission: "operations:read" },
  { href: "/plans", label: "Plans", permission: "plans:read" },
  { href: "/finance", label: "Finance", permission: "finance:read" },
  { href: "/dashboard", label: "Dashboard", permission: "dashboard:read" },
];

export interface HeaderUser {
  fullName: string;
  email: string;
  role: AppRole;
  permissions?: AppPermission[];
  jobTitle: string;
}

export function DialektosLogo({ href = "/learners" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-lg py-1 pr-1 focus-visible:outline-brand"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 42 36"
        className="h-7 w-8 shrink-0"
      >
        <path
          fill="#002E9E"
          fillRule="evenodd"
          clipRule="evenodd"
          d="M2 3H16.5C24.784 3 31.5 9.716 31.5 18C31.5 26.284 24.784 33 16.5 33H2V3ZM8.5 8.8H16.2C21.281 8.8 25.4 12.919 25.4 18C25.4 23.081 21.281 27.2 16.2 27.2H13.1L8.9 30.8L9.9 27.2H8.5V8.8Z"
        />
        <circle cx="36" cy="9" r="3.8" fill="#E11D24" />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">
        Dialektos
      </span>
    </Link>
  );
}

export function AppHeader({ user }: { user?: HeaderUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const displayName = user?.fullName ?? "Dialektos Team";
  const displaySubtitle = user?.jobTitle ?? "Staff Portal";

  const userPermissions = user?.permissions;
  const visibleLinks = React.useMemo(() => {
    if (!userPermissions) return NAV_LINKS;
    const permSet = new Set(userPermissions);
    return NAV_LINKS.flatMap((item) => {
      if (item.href === "/finance") {
        if (permSet.has("finance:read")) {
          return [item];
        }
        if (canAccessFinanceOperations(userPermissions)) {
          return [{ ...item, href: "/finance/operations" }];
        }
        return [];
      }
      return permSet.has(item.permission) ? [item] : [];
    });
  }, [userPermissions]);

  const homeHref = visibleLinks[0]?.href ?? "/settings";

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Unable to sign out right now.");
      setSigningOut(false);
    }
  }

  function navigateTo(href: string) {
    setMobileMenuOpen(false);
    router.push(href);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6 md:gap-8">
          <DialektosLogo href={homeHref} />
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {visibleLinks.map((item) => {
              const isFinanceNav =
                item.href === "/finance" || item.href === "/finance/operations";
              const isActive = isFinanceNav
                ? pathname === "/finance" || pathname.startsWith("/finance/")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition-colors",
                    isActive
                      ? "bg-brand-soft font-medium text-brand"
                      : "font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-900"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50"
              >
                <Avatar name={displayName} size="md" />
                <span className="hidden sm:block">
                  <span className="block text-sm font-medium leading-tight text-slate-900">
                    {displayName}
                  </span>
                  <span className="block text-xs leading-tight text-slate-500">
                    {displaySubtitle}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2.5 py-2 sm:hidden">
                <p className="text-sm font-medium text-slate-900">
                  {displayName}
                </p>
                <p className="text-xs text-slate-500">{displaySubtitle}</p>
              </div>
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem
                onSelect={() => {
                  navigateTo("/settings");
                }}
              >
                <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Settings &amp; Team
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={signingOut}
                onSelect={(e) => {
                  e.preventDefault();
                  void handleSignOut();
                }}
                className="text-rose-600 focus:text-rose-700"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {signingOut ? "Signing out..." : "Sign out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <nav
          aria-label="Mobile"
          className="border-t border-slate-200 bg-white px-4 py-2 md:hidden"
        >
          <ul className="space-y-1">
            {visibleLinks.map((item) => {
              const isFinanceNav =
                item.href === "/finance" || item.href === "/finance/operations";
              const isActive = isFinanceNav
                ? pathname === "/finance" || pathname.startsWith("/finance/")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "block rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-brand-soft text-brand"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Settings &amp; Team
              </Link>
            </li>
            <li>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
