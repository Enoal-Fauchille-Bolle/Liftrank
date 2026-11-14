import { describe, expect, test } from "vitest";
import { addedLoadToReps } from "./added-load.ts";

describe("addedLoadToReps", () => {
  test("adds the load to body weight before converting back", () => {
    // (68 + 8) × (1 + 10 / 30) = 101.33 kg, so 30 × (101.33 / 68 − 1) = 14.71 reps.
    expect(
      addedLoadToReps({ bodyweight: 68, addedLoad: 8, estimatedMax: 10 }),
    ).toBeCloseTo(14.7059, 4);
  });

  test("gives the estimated maximum without added load", () => {
    expect(
      addedLoadToReps({ bodyweight: 70, addedLoad: 0, estimatedMax: 15 }),
    ).toBeCloseTo(15, 12);
  });

  test("rises with the added load", () => {
    const at = (addedLoad: number) =>
      addedLoadToReps({ bodyweight: 70, addedLoad, estimatedMax: 12 });
    expect(at(10)).toBeGreaterThan(at(5));
  });
});
