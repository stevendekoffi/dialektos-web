import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CefrLevel } from "@/lib/domain/cefr";
import { computeLearnerCheckinMilestones } from "@/lib/domain/checkins";
import { addDaysToIso, getTodayIsoInParis } from "@/lib/domain/renewal";
import type {
  BulkMarkCheckinsInput,
  CheckinBoardData,
  CheckinRepository,
  CompletedCheckinBoardItem,
  LearnerCheckin,
  LearnerCheckinBoardItem,
  MarkCheckinInput,
  Subscription,
} from "@/lib/data/types";

type RawCheckinRow = Database["public"]["Tables"]["learner_checkins"]["Row"];

function mapCheckinRow(row: RawCheckinRow): LearnerCheckin {
  return {
    id: row.id,
    learnerId: row.learner_id,
    subscriptionId: row.subscription_id,
    milestoneDay: Number(row.milestone_day),
    dueDate: row.due_date.slice(0, 10),
    checkedInDate: row.checked_in_date.slice(0, 10),
    note: row.note ?? "",
    actorName: row.actor_name ?? "Dialektos Staff",
    createdAt: row.created_at,
  };
}

export function createSupabaseCheckinRepository(
  supabase: SupabaseClient<Database>
): CheckinRepository {
  return {
    async getBoardData(): Promise<CheckinBoardData> {
      const todayIso = getTodayIsoInParis();

      const [learnersRes, schedulesRes, checkinsRes] = await Promise.all([
        supabase
          .from("learners_overview")
          .select(
            "id, full_name, email, english_level, status, plan_name, class_id, class_name, teacher_id, teacher_name, enrolled_at"
          )
          .order("full_name", { ascending: true })
          .range(0, 5000),
        supabase
          .from("learner_schedules")
          .select(
            "learner_id, plan_id, renewal_date, cycle_subscription_id, cycle_start_date, cycle_billing_days, cycle_pause_days, updated_at"
          )
          .range(0, 5000),
        supabase
          .from("learner_checkins")
          .select("*")
          .order("checked_in_date", { ascending: false })
          .range(0, 5000),
      ]);

      if (learnersRes.error) {
        throw new Error(
          `Failed to load learners for check-ins: ${learnersRes.error.message}`
        );
      }
      if (schedulesRes.error) {
        throw new Error(
          `Failed to load schedule cycles for check-ins: ${schedulesRes.error.message}`
        );
      }
      if (checkinsRes.error) {
        throw new Error(
          `Failed to load check-in records: ${checkinsRes.error.message}`
        );
      }

      const learners = learnersRes.data ?? [];
      const learnerMap = new Map(learners.map((l) => [l.id, l]));

      const cycleByLearner = new Map<string, Subscription>();
      for (const sRow of schedulesRes.data ?? []) {
        const subId = sRow.cycle_subscription_id;
        const startDate = sRow.cycle_start_date;
        if (!subId || !startDate) continue;
        cycleByLearner.set(sRow.learner_id, {
          id: subId,
          learnerId: sRow.learner_id,
          planId: sRow.plan_id,
          planName: "",
          planSlug: "",
          amountFcfa: 0,
          paymentMode: "full",
          paidAmountFcfa: 0,
          remainingAmountFcfa: 0,
          secondPaymentDueDate: null,
          isSettled: true,
          kind: "enrollment",
          billingDays: Number(sRow.cycle_billing_days ?? 90),
          cyclePauseDays: Number(sRow.cycle_pause_days ?? 0),
          startDate: startDate.slice(0, 10),
          renewalDate: sRow.renewal_date.slice(0, 10),
          status: "active",
          isCurrent: true,
          createdAt: sRow.updated_at,
        });
      }

      const checkins = (checkinsRes.data ?? []).map(mapCheckinRow);
      const checkinsByLearner = new Map<string, LearnerCheckin[]>();
      for (const c of checkins) {
        const list = checkinsByLearner.get(c.learnerId) ?? [];
        list.push(c);
        checkinsByLearner.set(c.learnerId, list);
      }

      const dueItems: LearnerCheckinBoardItem[] = [];

      for (const learner of learners) {
        if (!learner.id || learner.status !== "active") continue;
        const cycleSub = cycleByLearner.get(learner.id);
        const learnerSubs = cycleSub ? [cycleSub] : [];
        const learnerCheckins = checkinsByLearner.get(learner.id) ?? [];

        const { cycleSubscription, nextDueMilestone } =
          computeLearnerCheckinMilestones({
            subscriptions: learnerSubs,
            completedCheckins: learnerCheckins,
            todayIso,
          });

        if (!cycleSubscription || !nextDueMilestone) continue;
        if (
          nextDueMilestone.urgency !== "overdue" &&
          nextDueMilestone.urgency !== "due_today" &&
          nextDueMilestone.urgency !== "approaching"
        ) {
          continue;
        }

        dueItems.push({
          learnerId: learner.id,
          learnerName: learner.full_name ?? "Learner",
          learnerEmail: learner.email ?? "",
          englishLevel: (learner.english_level ?? "B1") as CefrLevel,
          planName: learner.plan_name ?? "",
          classId: learner.class_id ?? null,
          className: learner.class_name ?? null,
          teacherId: learner.teacher_id ?? null,
          teacherName: learner.teacher_name ?? null,
          subscriptionId: cycleSubscription.id,
          cycleStartDate: cycleSubscription.startDate,
          cyclePauseDays: cycleSubscription.cyclePauseDays ?? 0,
          milestoneDay: nextDueMilestone.milestoneDay,
          dueDate: nextDueMilestone.dueDate,
          daysUntilDue: nextDueMilestone.daysUntilDue,
          urgency: nextDueMilestone.urgency,
        });
      }

      dueItems.sort((a, b) => {
        if (a.daysUntilDue !== b.daysUntilDue) {
          return a.daysUntilDue - b.daysUntilDue;
        }
        return a.learnerName.localeCompare(b.learnerName);
      });

      const recentCutoffIso = addDaysToIso(todayIso, -7);
      const completedItems: CompletedCheckinBoardItem[] = checkins
        .filter((c) => c.checkedInDate >= recentCutoffIso)
        .map((c) => {
          const l = learnerMap.get(c.learnerId);
          return {
            ...c,
            learnerName: l?.full_name ?? "Learner",
            learnerEmail: l?.email ?? "",
            englishLevel: (l?.english_level ?? "B1") as CefrLevel,
            className: l?.class_name ?? null,
            teacherName: l?.teacher_name ?? null,
          };
        });

      return {
        dueItems,
        completedItems,
        counts: {
          dueTotal: dueItems.length,
          milestone30: dueItems.filter((i) => i.milestoneDay === 30).length,
          milestone60: dueItems.filter((i) => i.milestoneDay === 60).length,
          milestone90Plus: dueItems.filter((i) => i.milestoneDay >= 90).length,
          completedTotal: completedItems.length,
        },
      };
    },

    async listByLearner(learnerId: string): Promise<LearnerCheckin[]> {
      const { data, error } = await supabase
        .from("learner_checkins")
        .select("*")
        .eq("learner_id", learnerId)
        .order("milestone_day", { ascending: false });

      if (error) {
        throw new Error(`Failed to load learner check-ins: ${error.message}`);
      }
      return (data ?? []).map(mapCheckinRow);
    },

    async markCheckedIn(
      input: MarkCheckinInput,
      actorName: string
    ): Promise<LearnerCheckin> {
      const checkedInDate =
        input.checkedInDate?.trim() || getTodayIsoInParis();
      const note = (input.note ?? "").trim();
      const actor = actorName.trim() || "Dialektos Staff";

      const { data, error } = await supabase
        .from("learner_checkins")
        .upsert(
          {
            learner_id: input.learnerId,
            subscription_id: input.subscriptionId,
            milestone_day: input.milestoneDay,
            due_date: input.dueDate,
            checked_in_date: checkedInDate,
            note,
            actor_name: actor,
          },
          { onConflict: "subscription_id,milestone_day" }
        )
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to record check-in.");
      }

      // Log non-financial timeline note
      await supabase.from("learner_events").insert({
        learner_id: input.learnerId,
        type: "note",
        from_value: `${input.milestoneDay}-day check-in due ${input.dueDate}`,
        to_value: `${input.milestoneDay}-day check-in completed on ${checkedInDate}${
          note ? ` — ${note}` : ""
        }`,
        actor_name: actor,
      });

      return mapCheckinRow(data);
    },

    async markManyCheckedIn(
      input: BulkMarkCheckinsInput,
      actorName: string
    ): Promise<LearnerCheckin[]> {
      if (input.items.length === 0) return [];
      const checkedInDate =
        input.checkedInDate?.trim() || getTodayIsoInParis();
      const note = (input.note ?? "").trim();
      const actor = actorName.trim() || "Dialektos Staff";

      const deduped = Array.from(
        new Map(
          input.items.map((item) => [
            `${item.subscriptionId}::${item.milestoneDay}`,
            item,
          ])
        ).values()
      );

      const { data, error } = await supabase
        .from("learner_checkins")
        .upsert(
          deduped.map((item) => ({
            learner_id: item.learnerId,
            subscription_id: item.subscriptionId,
            milestone_day: item.milestoneDay,
            due_date: item.dueDate,
            checked_in_date: checkedInDate,
            note,
            actor_name: actor,
          })),
          { onConflict: "subscription_id,milestone_day" }
        )
        .select("*");

      if (error) {
        throw new Error(error.message || "Failed to record bulk check-ins.");
      }

      await supabase.from("learner_events").insert(
        deduped.map((item) => ({
          learner_id: item.learnerId,
          type: "note" as const,
          from_value: `${item.milestoneDay}-day check-in due ${item.dueDate}`,
          to_value: `${item.milestoneDay}-day check-in completed on ${checkedInDate}${
            note ? ` — ${note}` : ""
          }`,
          actor_name: actor,
        }))
      );

      return (data ?? []).map(mapCheckinRow);
    },

    async undoCheckin(checkinId: string): Promise<void> {
      const { error } = await supabase
        .from("learner_checkins")
        .delete()
        .eq("id", checkinId);
      if (error) {
        throw new Error(`Failed to remove check-in: ${error.message}`);
      }
    },
  };
}
