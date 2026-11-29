import {
  compareCodePoints,
  ladderPoints,
  performance,
  rankAt,
  type Exercise,
  type IsoDate,
  type Measure,
  type Position,
  type RankingData,
  type RankingRow,
  type RankingSnapshot,
  type RankScale,
  type UnrankedReason,
  type WorkoutSet,
  WINDOW_DAYS,
} from "../ranking/index.ts";
import type { SetMark } from "../db/marks.ts";
import type { ShareCause } from "./chart-data.ts";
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
  /** Overall and muscle curves: what each exercise brought since the previous point. */
  readonly split?: readonly Share[];
}

/** The points of a change that come from one exercise. */
export interface Share {
  readonly exercise: string;
  readonly muscle: string;
  readonly points: number;
  readonly cause: ShareCause;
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
  // The snapshot of the previous point of each curve, "" for the overall one.
  const previous = new Map<string, RankingSnapshot>();
  for (const snapshot of snapshots) {
    for (const row of snapshot.rows) {
      if (row.kind !== "overall" && row.kind !== "muscle") continue;
      const p = point(snapshot.referenceDate, row.rank, row.points);
      if (p === undefined) continue;
      const key = row.kind === "overall" ? "" : row.muscle;
      const before = previous.get(key);
      previous.set(key, snapshot);
      const split =
        before === undefined
          ? undefined
          : splitChange(scale, ladder, before, snapshot, key || undefined);
      const q = split === undefined ? p : { ...p, split };
      if (row.kind === "overall") overall.push(q);
      else muscles.set(row.muscle, [...(muscles.get(row.muscle) ?? []), q]);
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

type Ranked = Extract<RankingRow, { kind: "exercise" }>;
type Group = Extract<RankingRow, { kind: "muscle" | "overall" }>;

/**
 * Splits the change of the overall rank, or of one muscle, between two snapshots into
 * the part each exercise brought. A muscle is the mean of its exercises and the overall
 * rank the mean of the muscles, so the change of the mean splits exactly: an exercise
 * kept counts its own change, one that enters counts its gap with the previous mean (so a
 * weak newcomer lowers the rank), one that leaves the opposite. The parts, on the scale's
 * own measure, become points at the rate of the whole move, then whole points that add
 * up to the change shown (largest remainders). Parts of 0 points are left out.
 */
export function splitChange(
  scale: RankScale,
  ladder: readonly string[],
  before: RankingSnapshot,
  after: RankingSnapshot,
  muscle?: string,
): Share[] {
  const measure = (p: Position) =>
    scale.basis === "percentile" ? p.percentile : p.level;
  const groupOf = (s: RankingSnapshot) =>
    s.rows.find((r): r is Group =>
      muscle === undefined
        ? r.kind === "overall"
        : r.kind === "muscle" && r.muscle === muscle,
    );
  const from = groupOf(before);
  const to = groupOf(after);
  if (from === undefined || to === undefined) return [];
  const musclesOf = (s: RankingSnapshot) =>
    new Map(
      s.rows.flatMap((r) => (r.kind === "muscle" ? [[r.muscle, r]] : [])),
    );
  const exercisesOf = (s: RankingSnapshot) =>
    new Map(
      s.rows.flatMap((r): [string, Ranked][] =>
        r.kind === "exercise" && (muscle === undefined || r.muscle === muscle)
          ? [[r.exercise, r]]
          : [],
      ),
    );
  const musclesBefore = musclesOf(before);
  const musclesAfter = musclesOf(after);
  // One muscle counts once in the overall mean; a muscle chart is its own mean.
  const muscleWeight = muscle === undefined ? 1 / musclesAfter.size : 1;
  const exercisesBefore = exercisesOf(before);
  const exercisesAfter = exercisesOf(after);

  const parts: { share: Omit<Share, "points">; part: number }[] = [];
  for (const name of new Set([
    ...exercisesBefore.keys(),
    ...exercisesAfter.keys(),
  ])) {
    const was = exercisesBefore.get(name);
    const is = exercisesAfter.get(name);
    const own = is ?? was;
    if (own === undefined) continue;
    const m = {
      before: musclesBefore.get(own.muscle),
      after: musclesAfter.get(own.muscle),
    };
    let part: number;
    let cause: ShareCause;
    if (m.before !== undefined && m.after !== undefined) {
      // A muscle in both: its mean moves, and with it the overall mean.
      const inMuscle = muscleWeight / m.after.exerciseCount;
      if (was !== undefined && is !== undefined) {
        part = (measure(is) - measure(was)) * inMuscle;
        cause =
          is.value > was.value
            ? "better"
            : is.value < was.value
              ? "worse"
              : "weight";
      } else if (is !== undefined) {
        part = (measure(is) - measure(m.before)) * inMuscle;
        cause = "new";
      } else {
        part = -(measure(own) - measure(m.before)) * inMuscle;
        cause = "left";
      }
    } else if (m.after !== undefined) {
      // A muscle new to the overall mean: its gap with the previous overall.
      part =
        ((measure(own) - measure(from)) * muscleWeight) / m.after.exerciseCount;
      cause = "new";
    } else if (m.before !== undefined) {
      part =
        (-(measure(own) - measure(from)) * muscleWeight) /
        m.before.exerciseCount;
      cause = "left";
    } else continue;
    if (part !== 0) {
      parts.push({
        share: { exercise: name, muscle: own.muscle, cause },
        part,
      });
    }
  }

  // Points per unit of measure over the whole move, or where it stands when the parts
  // cancel out exactly.
  const moved = measure(to) - measure(from);
  const step = moved === 0 ? 1e-6 : moved;
  const end =
    moved !== 0
      ? to
      : scale.basis === "percentile"
        ? { ...from, percentile: from.percentile + step }
        : { ...from, level: from.level + step };
  const rate = (ladderPoints(scale, end) - ladderPoints(scale, from)) / step;
  const raw = parts.map((p) => p.part * rate);
  const whole = raw.map(Math.floor);
  const short =
    pointsChange(ladder, from, to) - whole.reduce((a, b) => a + b, 0);
  const byRemainder = raw
    .map((r, i) => ({ i, rest: r - Math.floor(r) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder.slice(0, Math.max(0, short))) {
    whole[i] = (whole[i] ?? 0) + 1;
  }
  return parts
    .map((p, i) => ({ ...p.share, points: whole[i] ?? 0 }))
    .filter((s) => s.points !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.points) - Math.abs(a.points) ||
        compareFrench(a.exercise, b.exercise),
    );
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

/** The dates an exercise was done, from the sets the ranking counts. */
export const doneDates = (
  sessions: ReadonlyMap<IsoDate, readonly SessionExercise[]>,
  exercise: string,
): ReadonlySet<IsoDate> =>
  new Set(
    [...sessions].flatMap(([date, done]) =>
      done.some((e) => e.exercise === exercise) ? [date] : [],
    ),
  );

/** How an exercise's rank moved between the last two sessions it was done and ranked. */
export interface LastChange {
  readonly before: CurvePoint;
  readonly after: CurvePoint;
  readonly points: number;
}

export function lastChange(
  curve: Curve,
  done: ReadonlySet<IsoDate>,
  ladder: readonly string[],
): LastChange | undefined {
  const sessions = curve.filter((p) => done.has(p.date));
  const before = sessions.at(-2);
  const after = sessions.at(-1);
  return before === undefined || after === undefined
    ? undefined
    : { before, after, points: pointsChange(ladder, before, after) };
}

/** A small curve, each coordinate from 0 to 1 (`y` 0 at the bottom). */
export interface Sparkline {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  /** Heights of the rank edges the curve crosses, to stripe its box. */
  readonly edges: readonly number[];
}

/**
 * The window of days ending on `end`, as the ranking counts it, fitted to the lowest and
 * highest point; a flat curve sits in the middle. The window opens on the level of the
 * last point before it, if the curve has points inside.
 */
export function sparkline(curve: Curve, end: IsoDate): Sparkline {
  const last = dayOf(end);
  const first = last - (WINDOW_DAYS - 1);
  const inside = curve.filter((p) => p.day >= first && p.day <= last);
  const before = curve.filter((p) => p.day < first).at(-1);
  const shown =
    inside.length === 0 || before === undefined
      ? inside
      : [{ ...before, day: first }, ...inside];
  const heights = shown.map((p) => p.height);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const y = (height: number) =>
    high === low ? 0.5 : (height - low) / (high - low);
  const edges: number[] = [];
  for (let edge = Math.floor(low) + 1; edge < high; edge++) edges.push(y(edge));
  return {
    points: shown.map((p) => ({
      x: (p.day - first) / (WINDOW_DAYS - 1),
      y: y(p.height),
    })),
    edges,
  };
}

/** A set as recorded, with the load the ranking counts when the load rules change it. */
export interface LoggedSet extends WorkoutSet {
  readonly counted?: number;
  /** The ranking mark that applies to it, when one does. */
  readonly mark?: SetMark | undefined;
  /**
   * On the day page in edit mode, for a set that can be switched: its row, and whether it
   * counts when its workout counts, which the switch of the workout gives it back.
   */
  readonly edit?:
    { readonly id: number; readonly followOn: boolean } | undefined;
  /** What the set alone is worth, for the box shown over it. */
  readonly worth?: SetWorth | undefined;
  /** The calculator filled with this set, when the calculator offers its exercise. */
  readonly calculator?: string | undefined;
}

/** Whether a logged set counts towards the ranking once its marks are applied. */
export const isCounted = (set: LoggedSet) => set.mark?.counted !== false;

/** What one set alone is worth: its estimated maximum and the rank it gives. */
export interface SetWorth {
  /** Kilograms for a load, repetitions for a bodyweight exercise; none for a hold. */
  readonly estimate?:
    { readonly measure: "1rm" | "reps"; readonly value: number } | undefined;
  /** With the weight of its day, as if it counted; none when it cannot rank. */
  readonly rank?:
    { readonly rank: string; readonly points: number } | undefined;
}

/**
 * Ranks one set as `rankAt` would rank a window holding that set alone, the same way
 * `sessionRank` ranks a session. A set taken out of the ranking is ranked as if it
 * counted. `undefined` when there is nothing to show.
 */
export function setWorth(
  data: RankingData,
  exercise: Exercise,
  set: WorkoutSet,
): SetWorth | undefined {
  const measure = exercise.measure;
  if (measure == null || set.warmup) return undefined;
  const outcome = performance(set, exercise, data);
  const estimate =
    measure !== "time" && "value" in outcome
      ? { measure, value: outcome.value }
      : undefined;
  const row = rankAt({ ...data, sets: [set] }, set.date).rows.find(
    (r) => r.kind === "exercise" && r.exercise === exercise.name,
  );
  const rank =
    row?.kind === "exercise"
      ? { rank: row.rank, points: row.points }
      : undefined;
  return estimate === undefined && rank === undefined
    ? undefined
    : { estimate, rank };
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
  | { readonly kind: "unranked"; readonly reason: UnrankedReason }
  /** Every set taken out of the ranking: what the session would be worth with them. */
  | {
      readonly kind: "removed";
      readonly rank: string;
      readonly points: number;
    };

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
  sets: readonly LoggedSet[],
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
      // A set taken out cannot have earned the rank of the sets that count.
      if (!isCounted(s)) return false;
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
