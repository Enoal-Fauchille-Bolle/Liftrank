/**
 * Compensated sum (Neumaier), so that rounding errors of long float sums do not
 * change ranks. Matches the built-in `sum()` of Python 3.12 and later.
 */
export function compensatedSum(values: Iterable<number>): number {
  let sum = 0;
  let compensation = 0;
  for (const value of values) {
    const total = sum + value;
    compensation +=
      Math.abs(sum) >= Math.abs(value)
        ? sum - total + value
        : value - total + sum;
    sum = total;
  }
  return compensation !== 0 && Number.isFinite(compensation)
    ? sum + compensation
    : sum;
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) {
    throw new RangeError("Mean of an empty list");
  }
  return compensatedSum(values) / values.length;
}
