import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "neutral" | "success" | "warning" | "danger" | "mono" | "violet";
}

export function Badge({
  className,
  variant = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap border text-xs font-medium leading-none",
        variant === "neutral" &&
          "rounded-md border-slate-200 bg-slate-100/90 px-2 py-1 text-slate-700",
        variant === "mono" &&
          "rounded-md border-slate-200 bg-slate-100/90 px-2 py-1 font-mono text-slate-700",
        variant === "success" &&
          "rounded-full border-emerald-200/90 bg-emerald-50 px-2.5 py-1 text-emerald-700",
        variant === "warning" &&
          "rounded-full border-amber-200/90 bg-amber-50 px-2.5 py-1 text-amber-700",
        variant === "danger" &&
          "rounded-full border-rose-200/90 bg-rose-50 px-2.5 py-1 text-rose-700",
        variant === "violet" &&
          "rounded-full border-violet-200/90 bg-violet-50 px-2.5 py-1 text-violet-700",
        className
      )}
      {...props}
    />
  );
}
