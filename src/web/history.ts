import {
  compareCodePoints,
  performance,
  rankAt,
  type Exercise,
  type IsoDate,
  type Measure,
  type RankingData,
  type RankingSnapshot,
  type RankScale,
  type UnrankedReason,
  type WorkoutSet,
} from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import { bestsByDate } from "./records.ts";

/** One session date on one curve. */
export interface CurvePoint {
  readonly date: IsoDate;
  /** Days since 1970-01-01, to place the point in calendar time. */
  readonly day: number;
  readonly rank: string;
  readonly points: number;
  /** Position of the rank on the ladder plus its points as a fraction of one rank. */
  readonly height: number;
}

export type Curve = readonly CurvePoint[];

export interface History {
  /** Rank names from the lowest to the highest: the vertical axis of every chart. */
  readonly ladder: readonly string[];
  readonly firstDay: number;
  readonly lastDay: number;
  readonly overall: Curve;
  readonly muscles: readonly {
    readonly muscle: string;
    readonly curve: Curve;
  }[];
}

/** Rank names in order, whatever the kind of scale. */
export function rankLadder(scale: RankScale): string[] {
  return scale.basis === "percentile"
    ? scale.ranks.map((r) => r.name)
    : [...scale.levels.flatMap((l) => l.divisions), scale.top];
}

/**
 * Points won or lost between two points of a curve, counted across ranks: each rank is
 * worth 100 points, and the top rank counts with none. `chart.ts` repeats this formula.
 */
export function pointsChange(
  ladder: readonly string[],
  from: Pick<CurvePoint, "rank" | "points">,
  to: Pick<CurvePoint, "rank" | "points">,
): number {
  const position = (p: Pick<CurvePoint, "rank" | "points">) =>
    ladder.indexOf(p.rank) * 100 + p.points;
  return position(to) - position(from);
}

export const dayOf = (date: IsoDate) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const dateOf = (day: number): IsoDate =>
  new Date(day * 86_400_000).toISOString().slice(0, 10);

/** Curves of the overall rank and of each muscle, one point per session date. */
export function buildHistory(
  snapshots: readonly RankingSnapshot[],
  scale: RankScale,
): History | null {
  const first = snapshots[0];
  const last = snapshots.at(-1);
  if (first === undefined || last === undefined) return null;
  const ladder = rankLadder(scale);

  const point = (
    date: IsoDate,
    rank: string,
    points: number,
  ): CurvePoint | undefined => {
    const index = ladder.indexOf(rank);
    return index < 0
      ? undefined
      : { date, day: dayOf(date), rank, points, height: index + points / 100 };
  };

  const overall: CurvePoint[] = [];
  const muscles = new Map<string, CurvePoint[]>();
  for (const snapshot of snapshots) {
    for (const row of snapshot.rows) {
      if (row.kind !== "overall" && row.kind !== "muscle") continue;
      const p = point(snapshot.referenceDate, row.rank, row.points);
      if (p === undefined) continue;
      if (row.kind === "overall") overall.push(p);
      else muscles.set(row.muscle, [...(muscles.get(row.muscle) ?? []), p]);
    }
  }
  return {
    ladder,
    firstDay: dayOf(first.referenceDate),
    lastDay: dayOf(last.referenceDate),
    overall,
    muscles: [...muscles]
      .sort(([a], [b]) => compareFrench(a, b))
      .map(([muscle, curve]) => ({ muscle, curve })),
  };
}

/** One exercise done during a session, with its working sets (warm-ups left out). */
export interface SessionExercise {
  readonly exercise: string;
  /** Empty when the exercise is missing from the catalog. */
  readonly muscle: string;
  readonly sets: number;
}

/** What was done on each session date, exercises in the order they were recorded. */
export function buildSessions(
  sets: readonly WorkoutSet[],
  exercises: ReadonlyMap<string, Exercise>,
): ReadonlyMap<IsoDate, readonly SessionExercise[]> {
  const counts = new Map<IsoDate, Map<string, number>>();
  for (const s of sets) {
    if (s.warmup) continue;
    const day = counts.get(s.date) ?? new Map<string, number>();
    day.set(s.exercise, (day.get(s.exercise) ?? 0) + 1);
    counts.set(s.date, day);
  }
  return new Map(
    [...counts].map(([date, day]) => [
      date,
      [...day].map(([exercise, n]) => ({
        exercise,
        muscle: exercises.get(exercise)?.muscle ?? "",
        sets: n,
      })),
    ]),
  );
}

/** The rank of one exercise at each session date where it was ranked. */
export function exerciseCurve(
  snapshots: readonly RankingSnapshot[],
  ladder: readonly string[],
  exercise: string,
): Curve {
  return snapshots.flatMap((snapshot) => {
    const row = snapshot.rows.find(
      (r) => r.kind === "exercise" && r.exercise === exercise,
    );
    const index = row?.kind === "exercise" ? ladder.indexOf(row.rank) : -1;
    if (row?.kind !== "exercise" || index < 0) return [];
    const date = snapshot.referenceDate;
    return [
      {
        date,
        day: dayOf(date),
        rank: row.rank,
        points: row.points,
        height: index + row.points / 100,
      },
    ];
  });
}

/** A set as recorded, with the load the ranking counts when the load rules change it. */
export interface LoggedSet extends WorkoutSet {
  readonly counted?: number;
}

/** What the best set of one session alone is worth, with the weight of that day. */
export type SessionRank =
  | {
      readonly kind: "ranked";
      readonly rank: string;
      readonly points: number;
      /** Index in the session's sets of the set that earned it. */
      readonly best: number;
    }
  | { readonly kind: "unranked"; readonly reason: UnrankedReason };

/** One session of one exercise: its working sets, in the order they were recorded. */
export interface ExerciseSession {
  readonly date: IsoDate;
  readonly sets: readonly LoggedSet[];
  /** Absent when the ranking ignores the exercise altogether (no measure). */
  readonly rank?: SessionRank | undefined;
}

/**
 * Sessions of one exercise, newest first, warm-ups left out. `count` gives the load the
 * ranking counts for a set, or `undefined` to keep the one entered.
 */
export function exerciseSessions(
  sets: readonly WorkoutSet[],
  exercise: string,
  count: (set: WorkoutSet) => number | undefined = () => undefined,
): ExerciseSession[] {
  const byDate = new Map<IsoDate, LoggedSet[]>();
  for (const s of sets) {
    if (s.warmup || s.exercise !== exercise) continue;
    const counted = count(s);
    const logged = counted === undefined ? s : { ...s, counted };
    byDate.set(s.date, [...(byDate.get(s.date) ?? []), logged]);
  }
  return [...byDate]
    .sort(([a], [b]) => compareCodePoints(b, a))
    .map(([date, list]) => ({ date, sets: list }));
}

/**
 * Ranks one session as `rankAt` would rank a window holding that session alone, so its
 * best set, the weight of that day and every reason not to rank are the ranking's own.
 */
export function sessionRank(
  data: RankingData,
  exercise: Exercise,
  session: ExerciseSession,
): SessionRank | undefined {
  const alone = rankAt(
    {
      ...data,
      sets: data.sets.filter(
        (s) => s.date === session.date && s.exercise === exercise.name,
      ),
    },
    session.date,
  );
  const row = alone.rows.find(
    (r) =>
      (r.kind === "exercise" || r.kind === "unranked_exercise") &&
      r.exercise === exercise.name,
  );
  if (row?.kind === "exercise") {
    // The first set with that performance, as the ranking keeps the earliest on a tie.
    const best = session.sets.findIndex((s) => {
      const outcome = performance(s, exercise, data);
      return "value" in outcome && outcome.value === row.value;
    });
    return { kind: "ranked", rank: row.rank, points: row.points, best };
  }
  const reason =
    row?.kind === "unranked_exercise"
      ? row.reason
      : alone.excluded.get(exercise.name);
  return reason === undefined ? undefined : { kind: "unranked", reason };
}

/** `2026-03-02` becomes `02/03/2026`. */
export const frenchDate = (iso: IsoDate) => iso.split("-").reverse().join("/");

/** The best set of one session, measured as the ranking measures it. */
export interface PerformancePoint {
  readonly date: IsoDate;
  readonly day: number;
  readonly value: number;
}

/** One point per session of the exercise, oldest first, as the records page counts them. */
export function performanceCurve(
  data: RankingData,
  exercise: string,
): PerformancePoint[] {
  const points: PerformancePoint[] = [];
  for (const [date, bests] of bestsByDate(data)) {
    const value = bests.get(exercise);
    if (value !== undefined) points.push({ date, day: dayOf(date), value });
  }
  return points.sort((a, b) => compareCodePoints(a.date, b.date));
}

/** A value axis: from `low` to `high`, a grid line every `step`. */
export interface ValueAxis {
  readonly low: number;
  readonly high: number;
  readonly step: number;
}

/**
 * Fitted to the values, with a margin on both sides so the line never touches the edges,
 * never below zero, in round steps. Repetitions and seconds skip the 2.5 step.
 */
export function valueAxis(
  values: readonly number[],
  measure: Measure,
): ValueAxis {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const margin = Math.max((max - min) / 4, max / 20) || 1;
  const rough = (max - min + 2 * margin) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factors = measure === "1rm" ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10];
  const step = Math.max(
    measure === "1rm" ? 0 : 1,
    (factors.find((f) => f * power >= rough) ?? 10) * power,
  );
  const low = Math.max(0, Math.floor((min - margin) / step) * step);
  const high = Math.ceil((max + margin) / step) * step;
  return { low, high, step };
}
