import * as React from "react";
import { PortalHeader } from "@/components/layout/portal-header";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function LearnerPortalLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = await requireRole(["learner"]);

  return (
    <div className="min-h-screen bg-surface-canvas">
      <PortalHeader homeHref="/me" portalLabel="Learner Portal" user={user} />
      <main className="mx-auto max-w-[960px] px-4 py-7 sm:px-6">
        {children}
      </main>
    </div>
  );
}
