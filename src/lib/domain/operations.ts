import type { CefrLevel } from "@/lib/domain/cefr";

export const ACTION_TASK_TYPES = [
  "call",
  "live_session",
  "workout",
  "weekend_activity",
  "unit_test",
] as const;

export type ActionTaskType = (typeof ACTION_TASK_TYPES)[number];

export const ACTION_TASK_LABELS: Record<ActionTaskType, string> = {
  call: "Call",
  live_session: "Live Session",
  workout: "Workout",
  weekend_activity: "Week-end Activity",
  unit_test: "Unit Test",
};

export const ACTION_TASK_SHORT_LABELS: Record<ActionTaskType, string> = {
  call: "Call",
  live_session: "Live Session",
  workout: "Workout",
  weekend_activity: "Week-end Activity",
  unit_test: "Unit Test",
};

export const ACTION_TASK_FILTER_LABELS: Record<ActionTaskType, string> = {
  call: "Calls",
  live_session: "Live Sessions",
  workout: "Workouts",
  weekend_activity: "Week-end Activities",
  unit_test: "Unit Tests",
};

export const CALL_SUBTYPES = ["conversation", "dictation"] as const;
export type CallSubtype = (typeof CALL_SUBTYPES)[number];

export const CALL_SUBTYPE_LABELS: Record<CallSubtype, string> = {
  conversation: "Conversation",
  dictation: "Dictation",
};

export const CALL_GRADING_CRITERIA = [
  {
    key: "grammarScore",
    label: "Grammar & Accuracy",
    shortLabel: "Gram.",
  },
  {
    key: "lexicalScore",
    label: "Lexical Resource",
    shortLabel: "Lex.",
  },
  {
    key: "pronunciationScore",
    label: "Pronunciation",
    shortLabel: "Pron.",
  },
  {
    key: "fluencyScore",
    label: "Fluency & Flow",
    shortLabel: "Fluency",
  },
] as const;

export const DICTATION_GRADING_CRITERIA = [
  {
    key: "dictationScore",
    label: "Dictation",
    shortLabel: "Dict",
  },
  {
    key: "readingPronunciationScore",
    label: "Reading & Pronunciation",
    shortLabel: "Read & Pron.",
  },
] as const;

export function getCallScaleForLevel(
  level: CefrLevel | null | undefined
): { maxTotal: 10 | 20; maxPerCriterion: 2.5 | 5 } {
  if (level === "A1" || level === "A2") {
    return { maxTotal: 10, maxPerCriterion: 2.5 };
  }
  return { maxTotal: 20, maxPerCriterion: 5 };
}

export function getMaxScoreForTask(
  taskType: ActionTaskType,
  level: CefrLevel | null | undefined,
  callSubtype?: CallSubtype | null
): 10 | 20 | 50 | null {
  if (taskType === "call") {
    if (callSubtype === "dictation") {
      return 10;
    }
    return getCallScaleForLevel(level).maxTotal;
  }
  if (taskType === "unit_test") {
    return 50;
  }
  return null;
}

export function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatScoreValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return Number.isInteger(value)
    ? String(value)
    : String(roundScore(value));
}

export function computeActionTotalScore(params: {
  taskType: ActionTaskType;
  callSubtype?: CallSubtype | null;
  level: CefrLevel | null | undefined;
  grammarScore?: number | null;
  lexicalScore?: number | null;
  pronunciationScore?: number | null;
  fluencyScore?: number | null;
  dictationScore?: number | null;
  readingPronunciationScore?: number | null;
  unitTestScore?: number | null;
}): { totalScore: number | null; maxScore: 10 | 20 | 50 | null } {
  const maxScore = getMaxScoreForTask(
    params.taskType,
    params.level,
    params.callSubtype
  );

  if (params.taskType === "call") {
    const scores =
      params.callSubtype === "dictation"
        ? [params.dictationScore, params.readingPronunciationScore]
        : [
            params.grammarScore,
            params.lexicalScore,
            params.pronunciationScore,
            params.fluencyScore,
          ];
    const hasAny = scores.some(
      (s) => s !== null && s !== undefined && Number.isFinite(s)
    );
    if (!hasAny) {
      return { totalScore: null, maxScore };
    }
    const sum = scores.reduce<number>(
      (acc, val) => acc + (typeof val === "number" && Number.isFinite(val) ? val : 0),
      0
    );
    return {
      totalScore: Math.min(maxScore ?? 20, Math.max(0, roundScore(sum))),
      maxScore,
    };
  }

  if (params.taskType === "unit_test") {
    if (
      params.unitTestScore === null ||
      params.unitTestScore === undefined ||
      !Number.isFinite(params.unitTestScore)
    ) {
      return { totalScore: null, maxScore: 50 };
    }
    return {
      totalScore: Math.min(50, Math.max(0, roundScore(params.unitTestScore))),
      maxScore: 50,
    };
  }

  return { totalScore: null, maxScore: null };
}
