import { differenceInCalendarDays, parseISO } from "date-fns";
import { addDaysToIso, getTodayIsoInParis } from "@/lib/domain/renewal";
import type {
  LearnerCheckin,
  LearnerCheckinMilestoneState,
  Subscription,
} from "@/lib/data/types";

export const CHECKIN_MILESTONES = [30, 60, 90, 120, 150, 180] as const;
export type CheckinMilestoneDay = (typeof CHECKIN_MILESTONES)[number];

/**
 * Show learners starting 3 days before a milestone due date, and keep them
 * in the "To Contact" queue until explicitly marked Checked-in.
 */
export const CHECKIN_APPROACH_WINDOW_DAYS = 3;

export function resolveCycleSubscription(
  subscriptions: Subscription[]
): Subscription | null {
  if (subscriptions.length === 0) return null;

  const sorted = [...subscriptions].sort((a, b) => {
    const startCmp = b.startDate.localeCompare(a.startDate);
    if (startCmp !== 0) return startCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  // Latest enrollment or renewal defines the current check-in cycle start
  const cycleOrigin =
    sorted.find((s) => s.kind === "enrollment" || s.kind === "renewal") ??
    sorted[0];

  const currentActive =
    sorted.find((s) => s.isCurrent) ?? sorted[0];

  const cyclePauseDays = Math.max(
    cycleOrigin.cyclePauseDays ?? 0,
    currentActive?.cyclePauseDays ?? 0
  );

  return {
    ...cycleOrigin,
    renewalDate: currentActive?.renewalDate ?? cycleOrigin.renewalDate,
    billingDays: Math.max(
      cycleOrigin.billingDays,
      currentActive?.billingDays ?? cycleOrigin.billingDays
    ),
    cyclePauseDays,
  };
}

export function computeLearnerCheckinMilestones(params: {
  subscriptions: Subscription[];
  completedCheckins: LearnerCheckin[];
  todayIso?: string;
}): {
  cycleSubscription: Subscription | null;
  milestones: LearnerCheckinMilestoneState[];
  nextDueMilestone: LearnerCheckinMilestoneState | null;
} {
  const { subscriptions, completedCheckins, todayIso = getTodayIsoInParis() } =
    params;

  const cycleSubscription = resolveCycleSubscription(subscriptions);
  if (!cycleSubscription || !cycleSubscription.startDate) {
    return {
      cycleSubscription: null,
      milestones: [],
      nextDueMilestone: null,
    };
  }

  const cyclePauseDays = Math.max(0, cycleSubscription.cyclePauseDays ?? 0);
  const actualSpanDays = Math.max(
    cycleSubscription.billingDays,
    differenceInCalendarDays(
      parseISO(cycleSubscription.renewalDate.slice(0, 10)),
      parseISO(cycleSubscription.startDate.slice(0, 10))
    ) || cycleSubscription.billingDays
  );

  // Base non-paused subscription duration (e.g. 90 for a 90d plan even if shifted by +14 pause days)
  const baseDurationDays = Math.max(30, actualSpanDays - cyclePauseDays);

  const checkinsByMilestone = new Map<number, LearnerCheckin>();
  for (const c of completedCheckins) {
    if (c.subscriptionId === cycleSubscription.id) {
      checkinsByMilestone.set(c.milestoneDay, c);
    }
  }

  const applicableDays = CHECKIN_MILESTONES.filter(
    (m) => m <= baseDurationDays
  );
  const targetMilestones =
    applicableDays.length > 0 ? applicableDays : ([30] as const);

  const todayDate = parseISO(todayIso.slice(0, 10));

  const milestones: LearnerCheckinMilestoneState[] = targetMilestones.map(
    (milestoneDay) => {
      const completed = checkinsByMilestone.get(milestoneDay) ?? null;
      const dueDate = addDaysToIso(
        cycleSubscription.startDate,
        milestoneDay + cyclePauseDays
      );
      const effectiveDueDate = completed?.dueDate || dueDate;
      const daysUntilDue = differenceInCalendarDays(
        parseISO(effectiveDueDate.slice(0, 10)),
        todayDate
      );

      let urgency: LearnerCheckinMilestoneState["urgency"];
      if (completed) {
        urgency = "completed";
      } else if (daysUntilDue < 0) {
        urgency = "overdue";
      } else if (daysUntilDue === 0) {
        urgency = "due_today";
      } else if (daysUntilDue <= CHECKIN_APPROACH_WINDOW_DAYS) {
        urgency = "approaching";
      } else {
        urgency = "upcoming";
      }

      return {
        milestoneDay,
        subscriptionId: cycleSubscription.id,
        dueDate: effectiveDueDate,
        daysUntilDue,
        urgency,
        completedCheckin: completed,
      };
    }
  );

  const nextDueMilestone =
    milestones.find(
      (m) =>
        !m.completedCheckin &&
        (m.urgency === "overdue" ||
          m.urgency === "due_today" ||
          m.urgency === "approaching")
    ) ?? null;

  return {
    cycleSubscription,
    milestones,
    nextDueMilestone,
  };
}

export function formatCheckinTimingLabel(daysUntilDue: number): string {
  if (daysUntilDue === 0) return "Due today";
  if (daysUntilDue > 0) {
    return daysUntilDue === 1 ? "In 1 day" : `In ${daysUntilDue} days`;
  }
  const overdue = Math.abs(daysUntilDue);
  return overdue === 1 ? "1 day overdue" : `${overdue} days overdue`;
}
