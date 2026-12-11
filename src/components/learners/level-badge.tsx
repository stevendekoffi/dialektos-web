import { Badge } from "@/components/ui/badge";
import { formatCefrLabel, type CefrLevel } from "@/lib/domain/cefr";

export function LevelBadge({ level }: { level: CefrLevel }) {
  return <Badge variant="mono">{formatCefrLabel(level)}</Badge>;
}
