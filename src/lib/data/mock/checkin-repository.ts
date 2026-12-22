import {
  computeLearnerCheckinMilestones,
} from "@/lib/domain/checkins";
import { addDaysToIso, getTodayIsoInParis } from "@/lib/domain/renewal";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";
import type {
  BulkMarkCheckinsInput,
  CheckinBoardData,
  CheckinRepository,
  CompletedCheckinBoardItem,
  LearnerCheckin,
  LearnerCheckinBoardItem,
  MarkCheckinInput,
} from "@/lib/data/types";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

export function createMockCheckinRepository(
  customStore?: MockStore
): CheckinRepository {
  const store = customStore ?? getSharedMockStore();

  return {
    async getBoardData(): Promise<CheckinBoardData> {
      const todayIso = getTodayIsoInParis();
      const dueItems: LearnerCheckinBoardItem[] = [];

      for (const learner of store.learners) {
        if (learner.status !== "active") continue;

        const learnerCheckins = store.checkins.filter(
          (c) => c.learnerId === learner.id
        );
        const { cycleSubscription, nextDueMilestone } =
          computeLearnerCheckinMilestones({
            subscriptions: learner.subscriptions,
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

        const matchedClass = learner.classId
          ? (store.classes.find((c) => c.id === learner.classId) ?? null)
          : null;
        const matchedTeacher = learner.teacherId
          ? (store.teachers.find((t) => t.id === learner.teacherId) ?? null)
          : null;

        dueItems.push({
          learnerId: learner.id,
          learnerName: learner.fullName,
          learnerEmail: learner.email,
          englishLevel: learner.englishLevel,
          planName: learner.planName,
          classId: learner.classId ?? null,
          className: matchedClass?.name ?? learner.className ?? null,
          teacherId: learner.teacherId,
          teacherName: matchedTeacher?.fullName ?? learner.teacherName ?? null,
          subscriptionId: cycleSubscription.id,
          cycleStartDate: cycleSubscription.startDate,
          cyclePauseDays: cycleSubscription.cyclePauseDays ?? 0,
          milestoneDay: nextDueMilestone.milestoneDay,
          dueDate: nextDueMilestone.dueDate,
          daysUntilDue: nextDueMilestone.daysUntilDue,
          urgency: nextDueMilestone.urgency,
        });
      }

      // Most overdue first, then due today, then approaching
      dueItems.sort((a, b) => {
        if (a.daysUntilDue !== b.daysUntilDue) {
          return a.daysUntilDue - b.daysUntilDue;
        }
        return a.learnerName.localeCompare(b.learnerName);
      });

      const recentCutoffIso = addDaysToIso(todayIso, -7);
      const completedItems: CompletedCheckinBoardItem[] = [...store.checkins]
        .filter((c) => c.checkedInDate >= recentCutoffIso)
        .map((c) => {
          const learner = store.learners.find((l) => l.id === c.learnerId);
          return {
            ...c,
            learnerName: learner?.fullName ?? "Learner",
            learnerEmail: learner?.email ?? "",
            englishLevel: learner?.englishLevel ?? "B1",
            className: learner?.className ?? null,
            teacherName: learner?.teacherName ?? null,
          };
        })
        .sort((a, b) => b.checkedInDate.localeCompare(a.checkedInDate));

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
      return store.checkins
        .filter((c) => c.learnerId === learnerId)
        .sort((a, b) => b.milestoneDay - a.milestoneDay);
    },

    async markCheckedIn(
      input: MarkCheckinInput,
      actorName: string
    ): Promise<LearnerCheckin> {
      const checkedInDate =
        input.checkedInDate?.trim() || getTodayIsoInParis();
      const nowIso = new Date().toISOString();

      const existingIdx = store.checkins.findIndex(
        (c) =>
          c.subscriptionId === input.subscriptionId &&
          c.milestoneDay === input.milestoneDay
      );

      const record: LearnerCheckin = {
        id:
          existingIdx >= 0
            ? store.checkins[existingIdx].id
            : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        learnerId: input.learnerId,
        subscriptionId: input.subscriptionId,
        milestoneDay: input.milestoneDay,
        dueDate: input.dueDate,
        checkedInDate,
        note: (input.note ?? "").trim(),
        actorName: actorName.trim() || "Dialektos Staff",
        createdAt:
          existingIdx >= 0 ? store.checkins[existingIdx].createdAt : nowIso,
      };

      if (existingIdx >= 0) {
        store.checkins[existingIdx] = record;
      } else {
        store.checkins.push(record);
      }

      const learner = store.learners.find((l) => l.id === input.learnerId);
      if (learner) {
        learner.events.unshift({
          id: `evt-${Date.now()}`,
          learnerId: learner.id,
          type: "note",
          fromValue: `${input.milestoneDay}-day check-in due ${input.dueDate}`,
          toValue: `${input.milestoneDay}-day check-in completed on ${checkedInDate}${
            record.note ? ` — ${record.note}` : ""
          }`,
          actorName: record.actorName,
          createdAt: nowIso,
        });
      }

      return record;
    },

    async markManyCheckedIn(
      input: BulkMarkCheckinsInput,
      actorName: string
    ): Promise<LearnerCheckin[]> {
      const results: LearnerCheckin[] = [];
      for (const item of input.items) {
        results.push(
          await this.markCheckedIn(
            {
              ...item,
              checkedInDate: input.checkedInDate,
              note: input.note,
            },
            actorName
          )
        );
      }
      return results;
    },

    async undoCheckin(checkinId: string): Promise<void> {
      const idx = store.checkins.findIndex((c) => c.id === checkinId);
      if (idx === -1) throw new Error("Check-in record not found.");
      store.checkins.splice(idx, 1);
    },
  };
}
