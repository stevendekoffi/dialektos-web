"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { DialektosLogo } from "@/components/layout/app-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface PortalHeaderProps {
  homeHref: "/teach" | "/me";
  portalLabel: string;
  user: {
    fullName: string;
    email: string;
    jobTitle: string;
  };
}

export function PortalHeader({ homeHref, portalLabel, user }: PortalHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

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

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <DialektosLogo href={homeHref} />
          <Badge variant="neutral" className="hidden sm:inline-flex">
            {portalLabel}
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <Avatar name={user.fullName} size="md" />
            <div className="hidden text-left sm:block">
              <p className="text-sm font-medium leading-tight text-slate-900">
                {user.fullName}
              </p>
              <p className="text-xs leading-tight text-slate-500">
                {user.email}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
