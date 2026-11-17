import {
  bodyweightAt,
  latestSetDate,
  rankAt,
  type DatedBodyweight,
  type IsoDate,
  type RankingData,
  type RankingSnapshot,
} from "../ranking/index.ts";

/**
 * The ranks at the last session, with the latest body weight rather than that day's,
 * so a weight entered since counts (docs/decisions.md, 2026-11-15).
 */
export function currentRanks(data: RankingData): RankingSnapshot {
  const latest = data.bodyweights.at(-1);
  return rankAt(
    data,
    latestSetDate(data),
    latest === undefined ? {} : { bodyweightDate: latest.date },
  );
}

/** An exercise with sets but none in the window, so the snapshot has no row for it. */
export interface OutOfWindowExercise {
  readonly exercise: string;
  readonly muscle: string;
  readonly lastSetDate: IsoDate;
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
  const last = new Map<string, OutOfWindowExercise>();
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
    if (set.date > (last.get(exercise.name)?.lastSetDate ?? "")) {
      last.set(exercise.name, {
        exercise: exercise.name,
        muscle: exercise.muscle,
        lastSetDate: set.date,
      });
    }
  }
  return [...last.values()].filter((e) => e.lastSetDate < snapshot.windowStart);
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
