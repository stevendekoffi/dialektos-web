import { Clock } from "lucide-react";
import { formatRenewalLabel, getRenewalUrgency } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

export function RenewalBadge({
  daysLeft,
  className,
}: {
  daysLeft: number;
  className?: string;
}) {
  const urgency = getRenewalUrgency(daysLeft);
  const label = formatRenewalLabel(daysLeft);

  if (urgency === "urgent" || urgency === "overdue") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-rose-200/90 bg-rose-50 px-2.5 py-1 font-mono text-xs font-medium leading-none text-rose-700",
          className
        )}
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "whitespace-nowrap font-mono text-xs text-slate-500",
        className
      )}
    >
      {label}
    </span>
  );
}
