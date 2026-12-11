import { Badge } from "@/components/ui/badge";
import {
  TEACHER_STATUS_LABELS,
  type TeacherStatus,
} from "@/lib/validation/teacher";
import { cn } from "@/lib/utils";

export function TeacherStatusBadge({ status }: { status: TeacherStatus }) {
  const isActive = status === "active";
  return (
    <Badge variant={isActive ? "success" : "danger"}>
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          isActive ? "bg-emerald-500" : "bg-rose-500"
        )}
      />
      <span>{TEACHER_STATUS_LABELS[status]}</span>
    </Badge>
  );
}
