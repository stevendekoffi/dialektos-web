import type { Metadata } from "next";
import {
  TeacherPortal,
  type TeacherPortalData,
  type TeacherPortalLearner,
} from "@/components/portals/teacher-portal";
import { requireRole } from "@/lib/auth/session";
import { formatTeacherPhone } from "@/lib/domain/phone-codes";

export const metadata: Metadata = {
  title: "My Teaching",
};

export const dynamic = "force-dynamic";

export default async function TeacherPortalPage() {
  const { user, supabase } = await requireRole(["teacher"]);

  const { data: teacherRow } = await supabase
    .from("teachers")
    .select("*")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!teacherRow) {
    return <TeacherPortal data={null} />;
  }

  const [methodsRes, learnersRes] = await Promise.all([
    supabase
      .from("teacher_payment_methods")
      .select("method, phone_number")
      .eq("teacher_id", teacherRow.id),
    supabase
      .from("learners")
      .select("*")
      .eq("teacher_id", teacherRow.id)
      .neq("status", "churn")
      .order("full_name", { ascending: true }),
  ]);

  const learnerIds = (learnersRes.data ?? []).map((l) => l.id);
  const notesByLearner = new Map<
    string,
    TeacherPortalLearner["recentNotes"]
  >();

  if (learnerIds.length > 0) {
    const { data: eventsData } = await supabase
      .from("learner_events")
      .select("id, learner_id, to_value, actor_name, created_at")
      .in("learner_id", learnerIds)
      .eq("type", "note")
      .order("created_at", { ascending: false });

    for (const evt of eventsData ?? []) {
      const list = notesByLearner.get(evt.learner_id) ?? [];
      list.push({
        id: evt.id,
        toValue: evt.to_value,
        actorName: evt.actor_name,
        createdAt: evt.created_at,
      });
      notesByLearner.set(evt.learner_id, list);
    }
  }

  const data: TeacherPortalData = {
    teacherName: teacherRow.full_name,
    email: teacherRow.email,
    phone: formatTeacherPhone(
      teacherRow.phone_country_code,
      teacherRow.phone_number
    ),
    classesTaught: teacherRow.classes_taught,
    paymentMethods: (methodsRes.data ?? []).map((m) => ({
      method: m.method,
      phoneNumber: m.phone_number,
    })),
    learners: (learnersRes.data ?? []).map((l) => ({
      id: l.id,
      fullName: l.full_name,
      email: l.email,
      companyName: l.company_name,
      countryCode: l.country_code,
      englishLevel: l.english_level,
      status: l.status,
      notes: l.notes,
      recentNotes: notesByLearner.get(l.id) ?? [],
    })),
  };

  return <TeacherPortal data={data} />;
}
