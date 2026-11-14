import type { AddedLoadConversion } from "./types.ts";

/**
 * Epley applied to body weight plus added load, then read back as repetitions at
 * body weight. Without added load it gives the estimated maximum, up to rounding.
 * The order of operations is the reference's, so the results match it exactly.
 */
export const addedLoadToReps: AddedLoadConversion = ({
  bodyweight,
  addedLoad,
  estimatedMax,
}) => {
  const total = (bodyweight + addedLoad) * (1 + estimatedMax / 30);
  return 30 * (total / bodyweight - 1);
};
