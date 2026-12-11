import { z } from "zod";
import { hasSupabasePublicConfig } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();
const safeIdentifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9-]+$/);

export function assertValidRecordId(
  id: string | null | undefined,
  entityName = "Record"
): string | null {
  if (!id || typeof id !== "string") {
    return `${entityName} ID is required.`;
  }

  const usesSupabase =
    hasSupabasePublicConfig() &&
    !process.env.VITEST &&
    process.env.DATA_SOURCE !== "mock";

  const valid = usesSupabase
    ? uuidSchema.safeParse(id).success
    : safeIdentifierSchema.safeParse(id).success;

  if (!valid) {
    return `Invalid ${entityName.toLowerCase()} ID format.`;
  }

  return null;
}
