import {
  ladderPoints,
  latestBodyweight,
  locate,
  rankLabel,
  rankStartValues,
  thresholdsAt,
  type Exercise,
  type Measure,
  type RankingData,
} from "../ranking/index.ts";
import type { RankEmblem } from "../reference/types.ts";

/** A column of the chart: one rank, the family it is labelled under and where it starts. */
export interface NeededRank {
  readonly rank: string;
  readonly family: string | null;
  /** Performance at which the rank starts, `null` when none reaches it. */
  readonly value: number | null;
  /** The first value written on the page that reaches the rank: `value` rounded up. */
  readonly shown: number | null;
  /**
   * With a current performance: `null` for a rank it reaches, else what it lacks,
   * rounded up the same way.
   */
  readonly toGo?: number | null;
}

/** Where a performance sits on the chart, counted in ranks from the bottom of the ladder. */
export interface NeededSpot {
  readonly x: number;
  readonly value: number;
}

/** The performance each rank needs for one exercise at one body weight. */
export interface NeededChart {
  readonly measure: Measure;
  /** The ladder, lowest rank first; the top rank has a column of its own. */
  readonly ranks: readonly NeededRank[];
  /** Corners of the curve, up to the start of the top rank. */
  readonly points: readonly NeededSpot[];
  /** The current performance, absent without a rank in the window. */
  readonly current?: NeededSpot & {
    readonly rank: string;
    readonly points: number;
    readonly index: number;
  };
  /** The next rank and the first displayed value that reaches it. */
  readonly next?: { readonly rank: string; readonly value: number };
}

/** Displayed steps: tenths of a kilogram, whole repetitions, whole seconds. */
const STEPS_PER_UNIT: Record<Measure, number> = { "1rm": 10, reps: 1, time: 1 };

/**
 * The chart data, or `undefined` when the exercise has no standard to read or no body
 * weight is known. The body weight is the latest recorded one unless one is given, as
 * the calculator does with its field. Between two corners both the rank position and
 * the performance move in a straight line, so the corners are the rank starts and the
 * thresholds.
 */
export function neededChart(
  data: RankingData,
  exercise: Exercise,
  emblems: ReadonlyMap<string, RankEmblem>,
  current: number | undefined,
  bodyweight = latestBodyweight(data.bodyweights),
): NeededChart | undefined {
  const measure = exercise.measure;
  const rows = data.standards.get(exercise.standard) ?? [];
  if (measure === null || rows.length < 2 || bodyweight === undefined) {
    return undefined;
  }
  const thresholds = thresholdsAt(rows, bodyweight);
  const anchors = data.percentileAnchors;
  if (thresholds.length < 2 || anchors.length !== thresholds.length + 1) {
    return undefined;
  }
  const { scale } = data;
  const position = (value: number) => locate(value, thresholds, anchors);
  const indexAt = (value: number) =>
    ladder.findIndex((r) => r.rank === rankLabel(scale, position(value)).rank);

  // Rounded up, then checked, so a value shown always reaches its rank.
  const per = STEPS_PER_UNIT[measure];
  const shownFor = (index: number, value: number | null) => {
    if (value === null) return null;
    // Never below zero, which would also write a start of 0 as « -0 ».
    let steps = Math.max(0, Math.ceil(value * per - 1e-9));
    while (indexAt(steps / per) < index) steps++;
    return steps / per;
  };
  const ladder = rankStartValues(scale, thresholds, anchors).map(
    ({ rank, value }) => ({
      rank,
      family: emblems.get(rank)?.family ?? null,
      value,
    }),
  );
  const ranks: NeededRank[] = ladder.map((r, i) => ({
    ...r,
    shown: shownFor(i, r.value),
  }));
  const top = ranks.length - 1;
  const starts = ranks.flatMap((r, x) =>
    r.value === null ? [] : [{ x, value: r.value }],
  );
  const end = starts.at(-1)?.value ?? 0;
  const corners = [0, ...thresholds]
    .filter((v) => v < end && !starts.some((s) => s.value === v))
    .map((value) => ({ x: ladderPoints(scale, position(value)) / 100, value }));
  const points = [...starts, ...corners].sort((a, b) => a.value - b.value);

  if (current === undefined) return { measure, ranks, points };
  const label = rankLabel(scale, position(current));
  const index = ranks.findIndex((r) => r.rank === label.rank);
  const spot = {
    // The top rank has no points, so its dot sits in the middle of its column.
    x: index === top ? top + 0.5 : ladderPoints(scale, position(current)) / 100,
    value: current,
    rank: label.rank,
    points: label.points,
    index,
  };
  const withGaps = ranks.map((r, i) => ({
    ...r,
    toGo:
      i <= index || r.shown === null
        ? null
        : Math.ceil((r.shown - current) * per - 1e-9) / per,
  }));
  const following = withGaps[index + 1];
  return {
    measure,
    ranks: withGaps,
    points,
    current: spot,
    ...(following?.shown == null
      ? {}
      : { next: { rank: following.rank, value: following.shown } }),
  };
}
