import { beforeEach, describe, expect, it } from "vitest";
import { createMockLearnerRepository } from "@/lib/data/mock/learner-repository";
import { createMockOperationsRepository } from "@/lib/data/mock/operations-repository";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { parseProgressReportFilters } from "@/lib/validation/progress-report";

describe("Learner Progress Report filters & repository aggregations", () => {
  beforeEach(() => {
    delete (globalThis as { __dialektosMockStore?: unknown }).__dialektosMockStore;
  });

  it("parses timeframe presets and custom ranges cleanly", () => {
    const ref = new Date("2026-12-18T12:00:00Z");
    const def = parseProgressReportFilters({}, ref);
    expect(def.preset).toBe("30d");
    expect(def.thirtyDaysFrom).toBe("2026-11-19");
    expect(def.thirtyDaysTo).toBe("2026-12-18");
    expect(def.from).toBe("2026-11-19");
    expect(def.to).toBe("2026-12-18");

    const p90 = parseProgressReportFilters({ preset: "90d" }, ref);
    expect(p90.preset).toBe("90d");
    expect(p90.from).toBe("2026-09-20");
    expect(p90.thirtyDaysFrom).toBe("2026-11-19");

    const custom = parseProgressReportFilters(
      { from: "2026-11-10", to: "2026-10-01" },
      ref
    );
    expect(custom.preset).toBe("custom");
    expect(custom.from).toBe("2026-10-01");
    expect(custom.to).toBe("2026-11-10");
  });

  it("computes separated Conversation vs Dictation stats, dual A/B averages, CEFR cohort benchmarks, weak unit tests, and engagement counts", async () => {
    const learnerRepo = createMockLearnerRepository();
    const opsRepo = createMockOperationsRepository();
    const plans = await learnerRepo.listPlans();
    const plan = plans[0];
    const todayIso = getTodayIsoInParis();

    const mainLearner = await learnerRepo.create({
      fullName: "Awa Traore",
      email: "awa.traore@example.com",
      englishLevel: "B1",
      planId: plan.id,
      countryCode: "CI",
      status: "active",
      enrolledAt: todayIso,
      renewalDate: "2027-01-17",
    });

    const peerLearner = await learnerRepo.create({
      fullName: "Jean Koffi",
      email: "jean.koffi@example.com",
      englishLevel: "B1",
      planId: plan.id,
      countryCode: "CI",
      status: "active",
      enrolledAt: todayIso,
      renewalDate: "2027-01-17",
    });

    // 1. Older A2 conversation call (/10 scale) within last 90 days (still in 90d timeframe, outside 30d window? let's put in 90d!)
    await opsRepo.create({
      actionDate: "2026-10-10",
      taskType: "call",
      callSubtype: "conversation",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "A2",
      topicComment: "Past tense storytelling",
      grammarScore: 2,
      lexicalScore: 2,
      pronunciationScore: 1.5,
      fluencyScore: 2, // Total = 7.5 / 10
    });

    // 2. Recent B1 conversation calls (/20 scale) within last 30 days
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "call",
      callSubtype: "conversation",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Negotiating deadlines",
      grammarScore: 4,
      lexicalScore: 4,
      pronunciationScore: 3.5,
      fluencyScore: 4.5, // Total = 16 / 20
    });

    // 3. Separate dictation call (/10) within last 30 days (must NOT mix into Conversation avg!)
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "call",
      callSubtype: "dictation",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "A2",
      topicComment: "Numbers dictation",
      dictationScore: 7,
      readingPronunciationScore: 2, // Total = 9 / 10
    });

    // 4. Peer learner B1 conversation call for cohort benchmark (12 / 20 -> cohort avg (16 + 12)/2 = 14 / 20)
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "call",
      callSubtype: "conversation",
      learnerId: peerLearner.id,
      participantLabel: peerLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Daily standup",
      grammarScore: 3,
      lexicalScore: 3,
      pronunciationScore: 3,
      fluencyScore: 3, // Total = 12 / 20
    });

    // 5. Unit tests: 28/50 (weak <= 30), 30/50 (weak <= 30), 41/50 (strong)
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "unit_test",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Unit 4 Conditionals",
      unitTestScore: 28,
    });
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "unit_test",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Unit 5 Modals",
      unitTestScore: 30,
    });
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "unit_test",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Unit 6 Passive Voice",
      unitTestScore: 41,
    });

    // 6. Workouts & Week-end activities
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "workout",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Phrasal verbs drill",
    });
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "workout",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Listening summary",
    });
    await opsRepo.create({
      actionDate: todayIso,
      taskType: "weekend_activity",
      learnerId: mainLearner.id,
      participantLabel: mainLearner.fullName,
      cefrLevel: "B1",
      topicComment: "Debate club",
    });

    const filters = parseProgressReportFilters({
      preset: "custom",
      from: "2026-10-01",
      to: todayIso,
    });
    const report = await opsRepo.getLearnerProgressReport(
      mainLearner.id,
      filters
    );

    expect(report).not.toBeNull();
    if (!report) return;

    // Last 30 days calls = 1 B1 conversation + 1 dictation (the Oct 10 call is outside 30d)
    expect(report.callsLast30Days).toEqual({
      total: 2,
      conversations: 1,
      dictations: 1,
    });
    // Full timeframe calls = 2 conversations + 1 dictation
    expect(report.timeframeCalls).toEqual({
      total: 3,
      conversations: 2,
      dictations: 1,
    });

    // Dual A (/10) and B (/20) speaking tracks
    expect(report.hasTransitionedAcrossScales).toBe(true);
    expect(report.trackA.callCount).toBe(1);
    expect(report.trackA.avgScore).toBe(7.5);
    expect(report.trackA.maxScore).toBe(10);
    expect(report.trackA.criteria[0].avgScore).toBe(2);

    expect(report.trackB.callCount).toBe(1);
    expect(report.trackB.avgScore).toBe(16);
    expect(report.trackB.maxScore).toBe(20);
    expect(report.trackB.criteria[3].avgScore).toBe(4.5);

    // Whole B1 cohort benchmark in chosen timeframe = (16 + 12) / 2 = 14 / 20
    expect(report.currentCohortBenchmark.level).toBe("B1");
    expect(report.currentCohortBenchmark.avgScore).toBe(14);
    expect(report.currentCohortBenchmark.callCount).toBe(2);

    // Separated Dictation stats
    expect(report.dictation.callCount).toBe(1);
    expect(report.dictation.avgScore).toBe(9);
    expect(report.dictation.avgDictationScore).toBe(7);
    expect(report.dictation.avgReadingPronunciationScore).toBe(2);

    // Unit tests: avg = (28 + 30 + 41) / 3 = 33 / 50; weakest <= 30 sorted ascending
    expect(report.unitTests.takenCount).toBe(3);
    expect(report.unitTests.avgScore).toBe(33);
    expect(report.unitTests.weakestTests).toHaveLength(2);
    expect(report.unitTests.weakestTests[0].score).toBe(28);
    expect(report.unitTests.weakestTests[1].score).toBe(30);

    // Workouts & Week-end activities
    expect(report.workoutsCount).toBe(2);
    expect(report.weekendActivitiesCount).toBe(1);
  });
});
