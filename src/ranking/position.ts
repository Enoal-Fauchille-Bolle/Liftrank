import { pick } from "./pick.ts";
import type { Position, StandardRow } from "./types.ts";

/** Highest estimated percentile, kept below 100 so the top always stays reachable. */
export const PERCENTILE_CAP = 99.99;

function compareRows(a: StandardRow, b: StandardRow): number {
  if (a.bodyweight !== b.bodyweight) {
    return a.bodyweight < b.bodyweight ? -1 : 1;
  }
  const length = Math.min(a.thresholds.length, b.thresholds.length);
  for (let i = 0; i < length; i++) {
    const x = a.thresholds[i] ?? 0;
    const y = b.thresholds[i] ?? 0;
    if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return a.thresholds.length - b.thresholds.length;
}

/**
 * Thresholds at a body weight, interpolated linearly between two rows of the
 * standard: the two lightest rows up to the second row's weight, otherwise the
 * two heaviest, which extrapolates beyond the table.
 */
export function thresholdsAt(
  rows: readonly StandardRow[],
  bodyweight: number,
): number[] {
  if (rows.length < 2) {
    throw new RangeError("A standard needs at least two body-weight rows");
  }
  const sorted = [...rows].sort(compareRows);
  const [low, high] =
    bodyweight <= pick(sorted, 1).bodyweight
      ? [pick(sorted, 0), pick(sorted, 1)]
      : [pick(sorted, sorted.length - 2), pick(sorted, sorted.length - 1)];
  const t = (bodyweight - low.bodyweight) / (high.bodyweight - low.bodyweight);
  const length = Math.min(low.thresholds.length, high.thresholds.length);
  return low.thresholds
    .slice(0, length)
    .map((a, i) => a + t * (pick(high.thresholds, i) - a));
}

/**
 * Level index plus fraction, and estimated percentile, by linear interpolation
 * between zero, each threshold and their percentile anchors. Past the last
 * threshold the percentile keeps the slope of the last level, up to the cap.
 */
export function locate(
  value: number,
  thresholds: readonly number[],
  anchors: readonly number[],
): Position {
  const count = thresholds.length;
  if (count < 2 || anchors.length !== count + 1) {
    throw new RangeError(
      "Expected at least two thresholds and one more anchor than thresholds",
    );
  }
  const bounds = [0, ...thresholds];
  for (let i = 0; i < count; i++) {
    const upper = pick(bounds, i + 1);
    if (value < upper) {
      const lower = pick(bounds, i);
      const f = (value - lower) / (upper - lower);
      const from = pick(anchors, i);
      return {
        level: i + f,
        percentile: from + f * (pick(anchors, i + 1) - from),
      };
    }
  }
  const last = pick(thresholds, count - 1);
  const previous = pick(thresholds, count - 2);
  const top = pick(anchors, count);
  const percentile =
    top +
    ((value - last) / (last - previous)) * (top - pick(anchors, count - 1));
  return { level: count, percentile: Math.min(PERCENTILE_CAP, percentile) };
}
