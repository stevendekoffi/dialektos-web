import * as React from "react";
import { AppHeader } from "@/components/layout/app-header";
import { STAFF_ROLES } from "@/lib/auth/paths";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function StaffLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = await requireRole(STAFF_ROLES);

  return (
    <div className="min-h-screen bg-surface-canvas print:min-h-0 print:bg-white">
      <AppHeader user={user} />
      <main className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6 print:max-w-none print:px-0 print:py-0">
        {children}
      </main>
    </div>
  );
}
