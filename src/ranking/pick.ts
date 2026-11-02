/** Item at an index, failing loudly instead of returning `undefined`. */
export function pick<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new RangeError(`Missing item ${String(index)}`);
  }
  return item;
}
