import type { DatedBodyweight, IsoDate } from "./types.ts";

/**
 * Body weight in force on a date: the latest one dated that day or before, found by
 * bisection because the history asks for it once per set and per session date.
 * `undefined` before the first dated weight, where no body weight is known.
 */
export function bodyweightAt(
  bodyweights: readonly DatedBodyweight[],
  date: IsoDate,
): number | undefined {
  let low = 0;
  let high = bodyweights.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((bodyweights[middle]?.date ?? "") <= date) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return bodyweights[low - 1]?.bodyweight;
}

/** The most recent body weight, used by the current ranks; `undefined` when none is known. */
export function latestBodyweight(
  bodyweights: readonly DatedBodyweight[],
): number | undefined {
  return bodyweights.at(-1)?.bodyweight;
}
