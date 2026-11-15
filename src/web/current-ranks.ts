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
