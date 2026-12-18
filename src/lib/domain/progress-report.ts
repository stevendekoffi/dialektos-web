import type { CefrLevel } from "@/lib/domain/cefr";
import type { AttendanceStatus } from "@/lib/validation/attendance";
import {
  CALL_GRADING_CRITERIA,
  roundScore,
} from "@/lib/domain/operations";
import type {
  ActionReport,
  CohortBenchmark,
  ConversationTrackMetrics,
  LearnerProgressReport,
  ProgressCriteriaAverage,
  WeakUnitTestItem,
} from "@/lib/data/types";
import type { ProgressReportFilters } from "@/lib/validation/progress-report";

export interface CohortConversationSample {
  cefrLevel: CefrLevel | null;
  totalScore: number | null;
  maxScore: number | null;
}

function isALevel(level: CefrLevel | null | undefined): boolean {
  return level === "A1" || level === "A2";
}

function averageValues(values: Array<number | null | undefined>): number | null {
  const nums = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  if (nums.length === 0) return null;
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return roundScore(sum / nums.length);
}

function resolveConversationScale(
  action: Pick<ActionReport, "maxScore" | "cefrLevel">,
  fallbackLevel: CefrLevel
): 10 | 20 {
  if (action.maxScore === 10 || action.maxScore === 20) {
    return action.maxScore;
  }
  const effectiveLevel = action.cefrLevel ?? fallbackLevel;
  return isALevel(effectiveLevel) ? 10 : 20;
}

function buildTrackMetrics(params: {
  scale: 10 | 20;
  label: string;
  calls: ActionReport[];
  cohortLevelLabel: string;
  cohortSamples: CohortConversationSample[];
}): ConversationTrackMetrics {
  const { scale, label, calls, cohortLevelLabel, cohortSamples } = params;
  const maxPerCriterion: 2.5 | 5 = scale === 10 ? 2.5 : 5;

  const gradedCalls = calls.filter(
    (c) => typeof c.totalScore === "number" && Number.isFinite(c.totalScore)
  );
  const avgScore = averageValues(gradedCalls.map((c) => c.totalScore));

  const criteria: ProgressCriteriaAverage[] = CALL_GRADING_CRITERIA.map(
    (crit) => {
      const vals = calls
        .map((c) => c[crit.key])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      return {
        key: crit.key,
        label: crit.label,
        shortLabel: crit.shortLabel,
        avgScore: averageValues(vals),
        maxScore: maxPerCriterion,
        count: vals.length,
      };
    }
  );

  const cohortScores = cohortSamples
    .map((s) => s.totalScore)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  return {
    scale,
    label,
    callCount: calls.length,
    gradedCount: gradedCalls.length,
    avgScore,
    maxScore: scale,
    criteria,
    cohortLevelLabel,
    cohortAvgScore: averageValues(cohortScores),
    cohortCallCount: cohortScores.length,
  };
}

export function buildLearnerProgressReport(params: {
  learner: {
    id: string;
    fullName: string;
    englishLevel: CefrLevel;
  };
  learnerActions: ActionReport[];
  cohortConversationCalls: CohortConversationSample[];
  learnerAttendanceStatuses?: AttendanceStatus[];
  filters: ProgressReportFilters;
}): LearnerProgressReport {
  const {
    learner,
    learnerActions,
    cohortConversationCalls,
    learnerAttendanceStatuses = [],
    filters,
  } = params;

  const callsLast30 = learnerActions.filter(
    (a) =>
      a.taskType === "call" &&
      a.actionDate >= filters.thirtyDaysFrom &&
      a.actionDate <= filters.thirtyDaysTo
  );
  const last30Dictations = callsLast30.filter(
    (a) => a.callSubtype === "dictation"
  ).length;
  const last30Conversations = callsLast30.length - last30Dictations;

  const inTimeframe = learnerActions.filter(
    (a) => a.actionDate >= filters.from && a.actionDate <= filters.to
  );

  const timeframeCalls = inTimeframe.filter((a) => a.taskType === "call");
  const tfDictations = timeframeCalls.filter(
    (a) => a.callSubtype === "dictation"
  );
  const tfConversations = timeframeCalls.filter(
    (a) => a.callSubtype !== "dictation"
  );

  const aCalls = tfConversations.filter(
    (c) => resolveConversationScale(c, learner.englishLevel) === 10
  );
  const bCalls = tfConversations.filter(
    (c) => resolveConversationScale(c, learner.englishLevel) === 20
  );

  const aCallLevel = isALevel(learner.englishLevel)
    ? learner.englishLevel
    : ([...aCalls]
        .sort((x, y) => y.actionDate.localeCompare(x.actionDate))
        .find((c) => isALevel(c.cefrLevel))?.cefrLevel ?? null);

  const bCallLevel = !isALevel(learner.englishLevel)
    ? learner.englishLevel
    : ([...bCalls]
        .sort((x, y) => y.actionDate.localeCompare(x.actionDate))
        .find((c) => c.cefrLevel && !isALevel(c.cefrLevel))?.cefrLevel ?? null);

  const aCohortSamples = cohortConversationCalls.filter((s) => {
    const sc = s.maxScore ?? (isALevel(s.cefrLevel) ? 10 : 20);
    if (sc !== 10) return false;
    return aCallLevel ? s.cefrLevel === aCallLevel : isALevel(s.cefrLevel);
  });

  const bCohortSamples = cohortConversationCalls.filter((s) => {
    const sc = s.maxScore ?? (isALevel(s.cefrLevel) ? 10 : 20);
    if (sc !== 20) return false;
    return bCallLevel ? s.cefrLevel === bCallLevel : !isALevel(s.cefrLevel);
  });

  const trackA = buildTrackMetrics({
    scale: 10,
    label: "A1 / A2 Speaking (/10)",
    calls: aCalls,
    cohortLevelLabel: aCallLevel ?? "A1 / A2",
    cohortSamples: aCohortSamples,
  });

  const trackB = buildTrackMetrics({
    scale: 20,
    label: "B1 – C1 Speaking (/20)",
    calls: bCalls,
    cohortLevelLabel: bCallLevel ?? "B1 – C1",
    cohortSamples: bCohortSamples,
  });

  const currentScale: 10 | 20 = isALevel(learner.englishLevel) ? 10 : 20;
  const currentLevelCohortSamples = cohortConversationCalls.filter((s) => {
    const sc = s.maxScore ?? (isALevel(s.cefrLevel) ? 10 : 20);
    return s.cefrLevel === learner.englishLevel && sc === currentScale;
  });

  const currentCohortBenchmark: CohortBenchmark = {
    level: learner.englishLevel,
    maxScore: currentScale,
    avgScore: averageValues(
      currentLevelCohortSamples.map((s) => s.totalScore)
    ),
    callCount: currentLevelCohortSamples.filter(
      (s) => typeof s.totalScore === "number" && Number.isFinite(s.totalScore)
    ).length,
  };

  const gradedDictations = tfDictations.filter(
    (c) => typeof c.totalScore === "number" && Number.isFinite(c.totalScore)
  );

  const unitTestActions = inTimeframe.filter((a) => a.taskType === "unit_test");
  const gradedUnitTests = unitTestActions.filter(
    (u) => typeof u.totalScore === "number" && Number.isFinite(u.totalScore)
  );

  const weakestTests: WeakUnitTestItem[] = gradedUnitTests
    .filter((u) => (u.totalScore ?? 99) <= 30)
    .sort((a, b) => {
      const scoreDiff = (a.totalScore ?? 0) - (b.totalScore ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return b.actionDate.localeCompare(a.actionDate);
    })
    .map((u) => ({
      id: u.id,
      actionDate: u.actionDate,
      topicComment: u.topicComment,
      score: u.totalScore ?? 0,
      maxScore: 50,
      cefrLevel: u.cefrLevel,
      teacherName: u.teacherName,
    }));

  const weekendActivitiesCount = inTimeframe.filter(
    (a) => a.taskType === "weekend_activity"
  ).length;
  const workoutsCount = inTimeframe.filter(
    (a) => a.taskType === "workout"
  ).length;
  const liveSessionsCount = inTimeframe.filter(
    (a) => a.taskType === "live_session"
  ).length;

  let attendedSessions = 0;
  let absentSessions = 0;
  for (const st of learnerAttendanceStatuses) {
    if (st === "present") attendedSessions += 1;
    else absentSessions += 1; // Both "absent" and "excused" count as absences on Progress Report
  }

  return {
    learnerId: learner.id,
    learnerName: learner.fullName,
    currentLevel: learner.englishLevel,
    filters,
    callsLast30Days: {
      total: callsLast30.length,
      conversations: last30Conversations,
      dictations: last30Dictations,
    },
    timeframeCalls: {
      total: timeframeCalls.length,
      conversations: tfConversations.length,
      dictations: tfDictations.length,
    },
    hasTransitionedAcrossScales: aCalls.length > 0 && bCalls.length > 0,
    trackA,
    trackB,
    currentCohortBenchmark,
    dictation: {
      callCount: tfDictations.length,
      gradedCount: gradedDictations.length,
      avgScore: averageValues(gradedDictations.map((d) => d.totalScore)),
      maxScore: 10,
      avgDictationScore: averageValues(
        tfDictations.map((d) => d.dictationScore)
      ),
      avgReadingPronunciationScore: averageValues(
        tfDictations.map((d) => d.readingPronunciationScore)
      ),
    },
    unitTests: {
      takenCount: unitTestActions.length,
      gradedCount: gradedUnitTests.length,
      avgScore: averageValues(gradedUnitTests.map((u) => u.totalScore)),
      maxScore: 50,
      weakestTests,
    },
    weekendActivitiesCount,
    workoutsCount,
    liveSessionsCount,
    liveSessionsAttendance: {
      totalSessions: attendedSessions + absentSessions,
      attendedCount: attendedSessions,
      absentCount: absentSessions,
    },
  };
}
