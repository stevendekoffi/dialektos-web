"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaffAction } from "@/lib/auth/session";

const teacherNoteSchema = z.object({
  learnerId: z.string().uuid("Valid learner ID required."),
  note: z.string().trim().min(2, "Please enter a coaching note.").max(500),
});

export async function addTeacherNoteAction(input: {
  learnerId: string;
  note: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = teacherNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid note.",
    };
  }

  try {
    const ctx = await requireStaffAction(["teacher"]);
    const { error } = await ctx.supabase.from("learner_events").insert({
      learner_id: parsed.data.learnerId,
      type: "note",
      from_value: null,
      to_value: parsed.data.note,
      actor_id: ctx.user.id,
      actor_name: ctx.user.fullName,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/teach");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to add note.",
    };
  }
}
