import { pick } from "./pick.ts";
import { valueAtLevel, valueAtPercentile } from "./position.ts";
import { compensatedSum } from "./sum.ts";
import type {
  LevelScale,
  PercentileScale,
  Position,
  RankLabel,
  RankScale,
} from "./types.ts";

/** A rank of the ladder, and the points inside it before they are truncated. */
interface Spot {
  readonly rank: string;
  readonly index: number;
  readonly points: number;
}

function percentileSpot(scale: PercentileScale, percentile: number): Spot {
  if (scale.ranks.length === 0) {
    throw new RangeError("A percentile scale needs at least one rank");
  }
  // Published shares are often rounded, so they are brought back to 100.
  const total = compensatedSum(scale.ranks.map((r) => r.share));
  const position =
    scale.ceiling === null
      ? percentile
      : (Math.min(percentile, scale.ceiling) / scale.ceiling) * 100;
  const lastIndex = scale.ranks.length - 1;
  let cumulated = 0;
  for (const [index, rank] of scale.ranks.entries()) {
    const part = (rank.share / total) * 100;
    if (position < cumulated + part || index === lastIndex) {
      const points =
        index === lastIndex ? 0 : ((position - cumulated) / part) * 100;
      return { rank: rank.name, index, points };
    }
    cumulated += part;
  }
  throw new RangeError("Unreachable: the last rank always matches");
}

function levelSpot(scale: LevelScale, level: number): Spot {
  const divisions = scale.levels.flatMap((l) => l.divisions);
  if (level >= scale.levels.length) {
    return { rank: scale.top, index: divisions.length, points: 0 };
  }
  const zone = Math.trunc(level);
  const fraction = level - zone;
  const start = scale.levels
    .slice(0, zone)
    .reduce((n, l) => n + l.divisions.length, 0);
  const position = start + fraction * pick(scale.levels, zone).divisions.length;
  const index = Math.trunc(position);
  return {
    rank: pick(divisions, index),
    index,
    points: (position - index) * 100,
  };
}

const spotOf = (scale: RankScale, position: Position) =>
  scale.basis === "percentile"
    ? percentileSpot(scale, position.percentile)
    : levelSpot(scale, position.level);

/** Rank name and points for a position, on either kind of scale. */
export function rankLabel(scale: RankScale, position: Position): RankLabel {
  const spot = spotOf(scale, position);
  return { rank: spot.rank, points: Math.trunc(spot.points) };
}

/**
 * The position counted in points from the bottom of the ladder, 100 per rank, with the
 * decimals the rank label truncates: its whole part is the label's rank index × 100 plus
 * its points.
 */
export function ladderPoints(scale: RankScale, position: Position): number {
  const spot = spotOf(scale, position);
  return spot.index * 100 + spot.points;
}

/**
 * Where each rank of the ladder starts, lowest first: a percentile on a percentile
 * scale, a level index plus fraction on a level scale. The sums repeat those of the
 * forward reading, so a start falls in its own rank.
 */
export function rankStarts(
  scale: RankScale,
): { readonly rank: string; readonly start: number }[] {
  if (scale.basis === "level") {
    const starts = scale.levels.flatMap((l, zone) =>
      l.divisions.map((rank, j) => ({
        rank,
        start: zone + j / l.divisions.length,
      })),
    );
    return [...starts, { rank: scale.top, start: scale.levels.length }];
  }
  const total = compensatedSum(scale.ranks.map((r) => r.share));
  let cumulated = 0;
  return scale.ranks.map((rank) => {
    const position = cumulated;
    cumulated += (rank.share / total) * 100;
    return {
      rank: rank.name,
      start:
        scale.ceiling === null ? position : (position / 100) * scale.ceiling,
    };
  });
}

/**
 * The performance at which each rank starts, lowest first, for one set of thresholds
 * and anchors. `null` for a rank no performance reaches.
 */
export function rankStartValues(
  scale: RankScale,
  thresholds: readonly number[],
  anchors: readonly number[],
): { readonly rank: string; readonly value: number | null }[] {
  return rankStarts(scale).map(({ rank, start }) => ({
    rank,
    value:
      scale.basis === "level"
        ? valueAtLevel(start, thresholds)
        : valueAtPercentile(start, thresholds, anchors),
  }));
}
