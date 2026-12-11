import { Badge } from "@/components/ui/badge";
import {
  LEARNER_STATUS_LABELS,
  type LearnerStatus,
} from "@/lib/domain/status";
import { cn } from "@/lib/utils";

const STATUS_DOT_CLASS: Record<LearnerStatus, string> = {
  active: "bg-emerald-500",
  paused: "bg-amber-500",
  churn: "bg-rose-500",
};

const STATUS_VARIANT: Record<LearnerStatus, "success" | "warning" | "danger"> = {
  active: "success",
  paused: "warning",
  churn: "danger",
};

export function StatusBadge({ status }: { status: LearnerStatus }) {
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT_CLASS[status])}
      />
      <span>{LEARNER_STATUS_LABELS[status]}</span>
    </Badge>
  );
}
