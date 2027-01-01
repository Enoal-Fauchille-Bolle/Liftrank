import { sql } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { counts, saveMarks, type MarkChange } from "../db/marks.ts";
import {
  loadRankingViews,
  type MarkedSet,
  type RankingViews,
} from "../db/ranking-data.ts";
import {
  compareCodePoints,
  ladderPoints,
  rankHistory,
  type IsoDate,
  type RankScale,
  type RankingSnapshot,
} from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import { currentRanks } from "./current-ranks.ts";
import { frenchDate } from "./history.ts";
import { canSwitch } from "./mark-form.ts";
import { workoutTime } from "./marks.ts";
import { localized, text } from "./language.ts";

/** A rank before and after the change, as text. */
export interface RankMove {
  readonly name: string;
  readonly before: string;
  readonly after: string;
}

/** A current rank that changes, and by how much. */
export interface CurrentMove extends RankMove {
  readonly overall: boolean;
  /** In points over the whole scale, up or down; infinite for a rank gained or lost. */
  readonly size: number;
}

/** Sets of one exercise that stop counting, or count again. */
export interface SetGroup {
  readonly exercise: string;
  readonly count: number;
  /** Their session dates, `DD/MM/YYYY`, oldest first. */
  readonly dates: readonly string[];
}

/** Everything the confirmation says about a change of marks. */
export interface MarkPreview {
  /** What was asked, one line per mark. */
  readonly asked: readonly string[];
  readonly out: readonly SetGroup[];
  readonly back: readonly SetGroup[];
  /** Sets or exercises put back by hand that follow their whole again. */
  readonly cleared: number;
  /** Current ranks that change: the overall rank first, then muscles, then exercises. */
  readonly current: readonly RankMove[];
  /** Every set reached is older than the current window. */
  readonly onlyOld: boolean;
  /** Session dates whose overall rank changes, oldest first. */
  readonly history: readonly RankMove[];
}

/**
 * What `work` returns once it has written, inside a transaction rolled back at once, so a
 * preview uses the same rules as the save.
 */
export function undone<T>(db: Db, work: () => T): T {
  db.run(sql`BEGIN`);
  try {
    return work();
  } finally {
    db.run(sql`ROLLBACK`);
  }
}

/** The views the changes would give. */
export function viewsWith(
  db: Db,
  changes: readonly MarkChange[],
): RankingViews {
  return undone(db, () => {
    saveMarks(db, changes);
    return loadRankingViews(db);
  });
}

const rankText = (rank: { rank: string; points: number } | undefined) =>
  rank === undefined
    ? text().marks.unranked
    : text().home.sideRank(rank.rank, rank.points);

interface NamedRank {
  readonly name: string;
  readonly rank: string;
  /** Whole points from the bottom of the scale, as the texts show them. */
  readonly points: number;
}

/** Overall, muscle and exercise ranks of a snapshot by a key, with their text. */
function namedRanks(
  snapshot: RankingSnapshot,
  scale: RankScale,
): Map<string, NamedRank> {
  const ranks = new Map<string, NamedRank>();
  for (const row of snapshot.rows) {
    if (row.kind === "unranked_exercise") continue;
    const [key, name] =
      row.kind === "overall"
        ? ["0", text().marks.preview.overall]
        : row.kind === "muscle"
          ? [`1${row.muscle}`, row.muscle]
          : [`2${row.exercise}`, row.exercise];
    ranks.set(key, {
      name,
      rank: rankText(row),
      points: Math.trunc(ladderPoints(scale, row)),
    });
  }
  return ranks;
}

/** The rows whose text differs between two snapshots, overall first. */
export function moves(
  before: RankingSnapshot,
  after: RankingSnapshot,
  scale: RankScale,
): CurrentMove[] {
  const was = namedRanks(before, scale);
  const now = namedRanks(after, scale);
  const keys = [...new Set([...was.keys(), ...now.keys()])].sort(
    (a, b) =>
      compareCodePoints(a.slice(0, 1), b.slice(0, 1)) ||
      compareFrench(a.slice(1), b.slice(1)),
  );
  return keys.flatMap((key) => {
    const b = was.get(key);
    const a = now.get(key);
    const beforeText = b?.rank ?? text().marks.unranked;
    const afterText = a?.rank ?? text().marks.unranked;
    return beforeText === afterText
      ? []
      : [
          {
            name: (b ?? a)?.name ?? key,
            before: beforeText,
            after: afterText,
            overall: key === "0",
            size: a && b ? Math.abs(a.points - b.points) : Infinity,
          },
        ];
  });
}

/** Overall rank of each session date. */
function overallByDate(snapshots: readonly RankingSnapshot[]) {
  return new Map<IsoDate, string>(
    snapshots.map((s) => [
      s.referenceDate,
      rankText(s.rows.find((r) => r.kind === "overall")),
    ]),
  );
}

function groups(sets: readonly MarkedSet[]): SetGroup[] {
  const by = new Map<string, Set<IsoDate>>();
  const count = new Map<string, number>();
  for (const s of sets) {
    by.set(
      s.set.exercise,
      (by.get(s.set.exercise) ?? new Set()).add(s.set.date),
    );
    count.set(s.set.exercise, (count.get(s.set.exercise) ?? 0) + 1);
  }
  return [...by]
    .sort(([a], [b]) => compareFrench(a, b))
    .map(([exercise, dates]) => ({
      exercise,
      count: count.get(exercise) ?? 0,
      dates: [...dates].sort(compareCodePoints).map(frenchDate),
    }));
}

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);

/** "60 kg × 8", "15 reps", "1 min 15 s": enough to tell the sets of a day apart. */
export function setText(set: MarkedSet["set"]): string {
  const parts: string[] = [];
  if (set.load !== null) parts.push(`${numberFormat().format(set.load)} kg`);
  if (set.reps !== null) {
    parts.push(
      set.load === null
        ? text().exercise.reps(set.reps)
        : `× ${String(set.reps)}`,
    );
  }
  if (set.duration !== null) parts.push(text().home.duration(set.duration));
  return parts.join(" ");
}

/** One line per mark asked, in words, with what it does once saved. */
function askedLines(
  changes: readonly MarkChange[],
  before: RankingViews,
  after: RankingViews,
): string[] {
  const p = text().marks.preview;
  const byId = new Map(after.sets.map((s) => [s.id, s]));
  return changes.map((change) => {
    switch (change.kind) {
      case "workout":
        return p.workout(
          frenchDate(change.name.slice(0, 10)),
          workoutTime(change.name),
          change.counted === null,
        );
      case "exercise": {
        const muscle = before.all.exercises.get(change.name)?.muscle ?? "";
        return p.exercise(
          change.name,
          change.counted === false
            ? "out"
            : change.counted === null && after.marks.muscles.has(muscle)
              ? "withMuscle"
              : "back",
        );
      }
      case "muscle":
        return p.muscle(change.name, change.counted === null);
      case "set": {
        const stored = byId.get(change.id);
        if (stored === undefined) return "";
        return p.set(
          stored.set.exercise,
          frenchDate(stored.set.date),
          setText(stored.set),
          counts(stored.mark) ? "back" : "out",
        );
      }
    }
  });
}

/** What a change of marks does, before it is saved. */
export function previewMarks(
  db: Db,
  before: RankingViews,
  changes: readonly MarkChange[],
): MarkPreview {
  const after = viewsWith(db, changes);
  const afterById = new Map(after.sets.map((s) => [s.id, s]));
  const out: MarkedSet[] = [];
  const back: MarkedSet[] = [];
  let cleared = 0;
  const asked = new Set(
    changes.flatMap((c) => (c.kind === "set" ? [c.id] : [])),
  );
  for (const s of before.sets) {
    const now = afterById.get(s.id);
    // A set the ranking could never rank changes nothing worth listing.
    if (now === undefined || !canSwitch(s.set, before.all)) continue;
    const was = counts(s.mark);
    const is = counts(now.mark);
    if (was && !is) out.push(s);
    if (!was && is) back.push(s);
    if (s.own === true && now.own === null && !asked.has(s.id)) cleared += 1;
  }
  cleared += [...before.marks.exercises].filter(
    ([name, counted]) => counted && !after.marks.exercises.has(name),
  ).length;
  const was = currentRanks(before.counted);
  const is = currentRanks(after.counted);
  const reached = [...out, ...back];
  const onlyOld =
    reached.length > 0 &&
    reached.every(
      (s) => s.set.date < was.windowStart && s.set.date < is.windowStart,
    );
  const historyBefore = overallByDate(rankHistory(before.counted));
  const historyAfter = overallByDate(rankHistory(after.counted));
  const dates = [
    ...new Set([...historyBefore.keys(), ...historyAfter.keys()]),
  ].sort(compareCodePoints);
  return {
    asked: askedLines(changes, before, after).filter((line) => line !== ""),
    out: groups(out),
    back: groups(back),
    cleared,
    current: moves(was, is, before.counted.scale),
    onlyOld,
    history: dates.flatMap((date) => {
      const b = historyBefore.get(date) ?? text().marks.preview.noPoint;
      const a = historyAfter.get(date) ?? text().marks.preview.noPoint;
      return b === a ? [] : [{ name: frenchDate(date), before: b, after: a }];
    }),
  };
}
