"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useUpdateSearchParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = React.useTransition();

  const updateParams = React.useCallback(
    (
      updates: Record<string, string | undefined>,
      options: { resetPage?: boolean; replace?: boolean } = {}
    ) => {
      const { resetPage = true, replace = false } = options;
      const next = new URLSearchParams(searchParams.toString());

      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined || value === "") {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }

      if (resetPage && !("page" in updates)) {
        next.delete("page");
      }

      const qs = next.toString();
      const target = qs ? `${pathname}?${qs}` : pathname;

      startTransition(() => {
        if (replace) {
          router.replace(target, { scroll: false });
        } else {
          router.push(target, { scroll: false });
        }
      });
    },
    [pathname, router, searchParams]
  );

  return { updateParams, isPending };
}
