import {
  compareCodePoints,
  performance,
  type IsoDate,
  type Measure,
  type RankLabel,
  type RankingData,
  type RankingSnapshot,
} from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import { pointsChange } from "./history.ts";

/** A performance that beats every earlier session of the same exercise. */
export interface PersonalRecord {
  readonly exercise: string;
  readonly muscle: string;
  readonly measure: Measure;
  readonly value: number;
  /** The best of the earlier sessions, and the date of the first session that reached it. */
  readonly previous: number;
  readonly previousDate: IsoDate;
}

/** The records of one session date. */
export interface RecordDay {
  readonly date: IsoDate;
  readonly records: readonly PersonalRecord[];
}

// Values are shown to one decimal, so a smaller gain would read as no gain at all.
const tenths = (n: number) => Math.round(n * 10);

/**
 * Best performance of each exercise on each date, keyed by catalog name. Warm-ups and
 * sets the ranking cannot measure are left out, as in the ranking.
 */
export function bestsByDate(
  data: RankingData,
): Map<IsoDate, Map<string, number>> {
  const byDate = new Map<IsoDate, Map<string, number>>();
  for (const set of data.sets) {
    const exercise = data.exercises.get(set.exercise);
    if (exercise === undefined || exercise.measure === null || set.warmup) {
      continue;
    }
    const outcome = performance(set, exercise, data);
    if ("reason" in outcome) continue;
    const day = byDate.get(set.date) ?? new Map<string, number>();
    day.set(
      exercise.name,
      Math.max(day.get(exercise.name) ?? 0, outcome.value),
    );
    byDate.set(set.date, day);
  }
  return byDate;
}

/**
 * Session dates with at least one record, newest first. A record needs an earlier
 * session to beat, so the first session of an exercise sets none.
 */
export function findRecords(data: RankingData): RecordDay[] {
  const byDate = bestsByDate(data);
  const best = new Map<string, { value: number; date: IsoDate }>();
  const days: RecordDay[] = [];
  for (const date of [...byDate.keys()].sort(compareCodePoints)) {
    const records: PersonalRecord[] = [];
    for (const [name, value] of byDate.get(date) ?? []) {
      const before = best.get(name);
      if (before !== undefined && tenths(value) <= tenths(before.value)) {
        continue;
      }
      best.set(name, { value, date });
      const exercise = data.exercises.get(name);
      if (before === undefined || exercise?.measure == null) continue;
      records.push({
        exercise: name,
        muscle: exercise.muscle,
        measure: exercise.measure,
        value,
        previous: before.value,
        previousDate: before.date,
      });
    }
    if (records.length > 0) {
      records.sort((a, b) => compareFrench(a.exercise, b.exercise));
      days.push({ date, records });
    }
  }
  return days.reverse();
}

/**
 * How the rank of the exercise moved with a record, from the previous session day to the
 * record's day. A record can only keep or raise the rank, since it beats every set of the
 * earlier window and the thresholds do not change between dates.
 */
export type RankChange =
  /** No rank on the record's day: the exercise has no strength standard. */
  | { readonly kind: "unranked" }
  /** No rank on the previous session day: no set of the exercise in its window. */
  | { readonly kind: "new" }
  /** Points counted across ranks, as on the Évolution page; "up" when the rank itself rose. */
  | { readonly kind: "up" | "gain"; readonly points: number }
  /** Less than one point. */
  | { readonly kind: "same" };

export interface RankedRecord extends PersonalRecord {
  readonly date: IsoDate;
  readonly before: RankLabel | undefined;
  readonly after: RankLabel | undefined;
  readonly change: RankChange;
}

export interface RankedRecordDay {
  readonly date: IsoDate;
  readonly records: readonly RankedRecord[];
}

function exerciseRank(
  snapshot: RankingSnapshot | undefined,
  name: string,
): RankLabel | undefined {
  const row = snapshot?.rows.find(
    (r) => r.kind === "exercise" && r.exercise === name,
  );
  return row?.kind === "exercise"
    ? { rank: row.rank, points: row.points }
    : undefined;
}

function rankChange(
  ladder: readonly string[],
  before: RankLabel | undefined,
  after: RankLabel | undefined,
): RankChange {
  if (after === undefined) return { kind: "unranked" };
  if (before === undefined) return { kind: "new" };
  const points = pointsChange(ladder, before, after);
  if (points <= 0) return { kind: "same" };
  const up = ladder.indexOf(after.rank) > ladder.indexOf(before.rank);
  return { kind: up ? "up" : "gain", points };
}

/**
 * Adds to each record the rank of its exercise on the previous session day, of any
 * exercise, and on the record's day, both from the snapshots of `rankHistory`.
 */
export function rankRecords(
  days: readonly RecordDay[],
  snapshots: readonly RankingSnapshot[],
  ladder: readonly string[],
): RankedRecordDay[] {
  const byDate = new Map(snapshots.map((s) => [s.referenceDate, s]));
  const dates = [...byDate.keys()].sort(compareCodePoints);
  return days.map((day) => {
    const index = dates.indexOf(day.date);
    const previous = index > 0 ? byDate.get(dates[index - 1] ?? "") : undefined;
    const current = byDate.get(day.date);
    return {
      date: day.date,
      records: day.records.map((record) => {
        const before = exerciseRank(previous, record.exercise);
        const after = exerciseRank(current, record.exercise);
        return {
          ...record,
          date: day.date,
          before,
          after,
          change: rankChange(ladder, before, after),
        };
      }),
    };
  });
}
