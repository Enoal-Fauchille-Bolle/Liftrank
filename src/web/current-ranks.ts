import {
  bodyweightAt,
  latestSetDate,
  performance,
  rankAt,
  type DatedBodyweight,
  type IsoDate,
  type RankingData,
  type RankingSnapshot,
  type UnrankedReason,
} from "../ranking/index.ts";

const EMPTY_DATE: IsoDate = "1970-01-01";

/**
 * The ranks at the last session, with the latest body weight rather than that day's,
 * so a weight entered since counts (docs/decisions.md, 2026-11-15).
 */
export function currentRanks(data: RankingData): RankingSnapshot {
  const latest = data.bodyweights.at(-1);
  return rankAt(
    data,
    // Every set taken out of the ranking leaves no date: any date ranks nothing then.
    data.sets.length === 0 ? EMPTY_DATE : latestSetDate(data),
    latest === undefined ? {} : { bodyweightDate: latest.date },
  );
}

/** An exercise with sets but none in the window, so the snapshot has no row for it. */
export interface OutOfWindowExercise {
  readonly exercise: string;
  readonly muscle: string;
  readonly lastSetDate: IsoDate;
  /**
   * Why it could not rank even with a set in the window, as the ranking gives it
   * (`snapshot.excluded`); `null` when a new set would rank it.
   */
  readonly reason: UnrankedReason | null;
}

/**
 * Exercises left out of `snapshot` because their last set is older than its window. They
 * count for nothing; the home page lists them only so their page stays reachable.
 */
export function outOfWindow(
  data: RankingData,
  snapshot: RankingSnapshot,
): OutOfWindowExercise[] {
  const shown = new Set(
    snapshot.rows.flatMap((r) => ("exercise" in r ? [r.exercise] : [])),
  );
  const last = new Map<string, IsoDate>();
  const usable = new Set<string>();
  for (const set of data.sets) {
    // Skipped as the ranking skips them: such sets never give a row.
    const exercise = data.exercises.get(set.exercise);
    if (
      exercise === undefined ||
      exercise.measure === null ||
      set.warmup ||
      set.date > snapshot.referenceDate ||
      shown.has(exercise.name)
    ) {
      continue;
    }
    if (set.date > (last.get(exercise.name) ?? "")) {
      last.set(exercise.name, set.date);
    }
    if ("value" in performance(set, exercise, data)) {
      usable.add(exercise.name);
    }
  }
  const found: OutOfWindowExercise[] = [];
  for (const [name, date] of last) {
    const exercise = data.exercises.get(name);
    if (exercise === undefined || date >= snapshot.windowStart) continue;
    // Rankable once logged again: a standard and at least one usable set.
    const rankable = usable.has(name) && data.standards.has(exercise.standard);
    found.push({
      exercise: name,
      muscle: exercise.muscle,
      lastSetDate: date,
      reason: rankable ? null : (snapshot.excluded.get(name) ?? null),
    });
  }
  return found;
}

/** The weight behind a chart's last point and the later one behind the current ranks. */
export interface WeightGap {
  readonly chartDate: IsoDate;
  readonly chartWeight: number;
  readonly latestDate: IsoDate;
  readonly latestWeight: number;
}

/**
 * Why a chart ending on `chartEnd` and the current ranks can disagree: the latest weight
 * is dated after that day and differs from the weight in force then. `undefined` when
 * both use the same weight, or when no weight was known that day (nothing was ranked).
 */
export function weightGap(
  bodyweights: readonly DatedBodyweight[],
  chartEnd: IsoDate,
): WeightGap | undefined {
  const latest = bodyweights.at(-1);
  const chartWeight = bodyweightAt(bodyweights, chartEnd);
  if (
    latest === undefined ||
    chartWeight === undefined ||
    latest.date <= chartEnd ||
    latest.bodyweight === chartWeight
  ) {
    return undefined;
  }
  return {
    chartDate: chartEnd,
    chartWeight,
    latestDate: latest.date,
    latestWeight: latest.bodyweight,
  };
}
