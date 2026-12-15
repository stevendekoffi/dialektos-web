export const CEFR_LEVELS = ["A1", "A2", "B1", "B1+", "B2", "C1"] as const;

export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const CEFR_LABELS: Record<CefrLevel, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  "B1+": "Intermediate+",
  B2: "Upper-Int",
  C1: "Advanced",
};

export const CEFR_ORDER: Record<CefrLevel, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  "B1+": 4,
  B2: 5,
  C1: 6,
};

export function formatCefrLabel(level: CefrLevel): string {
  return `${level} ${CEFR_LABELS[level]}`;
}

function isCefrLevel(value: string | null | undefined): value is CefrLevel {
  return Boolean(value && (CEFR_LEVELS as readonly string[]).includes(value));
}

export function buildLevelProgression(
  currentLevel: CefrLevel,
  events: ReadonlyArray<{
    type: string;
    fromValue: string | null;
    toValue: string | null;
    createdAt: string;
  }>,
  subscriptions: ReadonlyArray<{
    startDate: string;
    cefrLevel?: CefrLevel | null;
    createdAt: string;
  }> = []
): CefrLevel[] {
  const levelEvents = events
    .filter((e) => e.type === "level_change")
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const sortedSubs = subscriptions
    .slice()
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        a.createdAt.localeCompare(b.createdAt)
    );

  const subsWithLevel = sortedSubs.filter(
    (s): s is typeof s & { cefrLevel: CefrLevel } => isCefrLevel(s.cefrLevel)
  );

  const trail: CefrLevel[] = [];
  const pushUnique = (lvl: CefrLevel) => {
    if (trail[trail.length - 1] !== lvl) {
      trail.push(lvl);
    }
  };

  if (subsWithLevel.length === 0) {
    if (levelEvents.length === 0) {
      return [currentLevel];
    }
    for (const evt of levelEvents) {
      if (isCefrLevel(evt.fromValue)) pushUnique(evt.fromValue);
      if (isCefrLevel(evt.toValue)) pushUnique(evt.toValue);
    }
    pushUnique(currentLevel);
    return trail.length > 0 ? trail : [currentLevel];
  }

  interface Checkpoint {
    date: string;
    seq: number;
    createdAt: string;
    level: CefrLevel;
  }

  const checkpoints: Checkpoint[] = [];
  const earliestSubHasLevel = Boolean(
    sortedSubs[0] && isCefrLevel(sortedSubs[0].cefrLevel)
  );

  if (!earliestSubHasLevel && isCefrLevel(levelEvents[0]?.fromValue)) {
    checkpoints.push({
      date: "0000-00-00",
      seq: 0,
      createdAt: "",
      level: levelEvents[0].fromValue,
    });
  }

  const subLevelsSeen = new Set<CefrLevel>();
  for (const sub of subsWithLevel) {
    subLevelsSeen.add(sub.cefrLevel);
    checkpoints.push({
      date: sub.startDate.slice(0, 10),
      seq: 1,
      createdAt: sub.createdAt,
      level: sub.cefrLevel,
    });
  }

  for (const evt of levelEvents) {
    if (isCefrLevel(evt.toValue) && !subLevelsSeen.has(evt.toValue)) {
      checkpoints.push({
        date: evt.createdAt.slice(0, 10),
        seq: 2,
        createdAt: evt.createdAt,
        level: evt.toValue,
      });
    }
  }

  checkpoints.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.seq - b.seq ||
      a.createdAt.localeCompare(b.createdAt)
  );

  for (const cp of checkpoints) {
    pushUnique(cp.level);
  }
  pushUnique(currentLevel);
  return trail.length > 0 ? trail : [currentLevel];
}
