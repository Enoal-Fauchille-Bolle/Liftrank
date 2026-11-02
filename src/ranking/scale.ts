import { pick } from "./pick.ts";
import { compensatedSum } from "./sum.ts";
import type {
  LevelScale,
  PercentileScale,
  Position,
  RankLabel,
  RankScale,
} from "./types.ts";

function percentileLabel(
  scale: PercentileScale,
  percentile: number,
): RankLabel {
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
        index === lastIndex
          ? 0
          : Math.trunc(((position - cumulated) / part) * 100);
      return { rank: rank.name, points };
    }
    cumulated += part;
  }
  throw new RangeError("Unreachable: the last rank always matches");
}

function levelLabel(scale: LevelScale, level: number): RankLabel {
  if (level >= scale.levels.length) {
    return { rank: scale.top, points: 0 };
  }
  const zone = Math.trunc(level);
  const fraction = level - zone;
  const divisions = scale.levels.flatMap((l) => l.divisions);
  const start = scale.levels
    .slice(0, zone)
    .reduce((n, l) => n + l.divisions.length, 0);
  const position = start + fraction * pick(scale.levels, zone).divisions.length;
  const index = Math.trunc(position);
  return {
    rank: pick(divisions, index),
    points: Math.trunc((position - index) * 100),
  };
}

/** Rank name and points for a position, on either kind of scale. */
export function rankLabel(scale: RankScale, position: Position): RankLabel {
  return scale.basis === "percentile"
    ? percentileLabel(scale, position.percentile)
    : levelLabel(scale, position.level);
}
