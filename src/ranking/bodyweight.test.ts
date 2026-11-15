import { describe, expect, test } from "vitest";
import { bodyweightAt, latestBodyweight } from "./bodyweight.ts";

const weights = [
  { date: "2026-01-01", bodyweight: 68 },
  { date: "2026-02-01", bodyweight: 70 },
  { date: "2026-03-01", bodyweight: 72 },
];

describe("bodyweightAt", () => {
  test("takes the latest weight dated that day or before", () => {
    expect(bodyweightAt(weights, "2026-01-01")).toBe(68);
    expect(bodyweightAt(weights, "2026-01-31")).toBe(68);
    expect(bodyweightAt(weights, "2026-02-01")).toBe(70);
    expect(bodyweightAt(weights, "2026-02-15")).toBe(70);
    expect(bodyweightAt(weights, "2027-01-01")).toBe(72);
  });

  test("knows no weight before the first one, nor without any", () => {
    expect(bodyweightAt(weights, "2025-12-31")).toBeUndefined();
    expect(bodyweightAt([], "2026-01-01")).toBeUndefined();
  });
});

describe("latestBodyweight", () => {
  test("is the last weight of the list", () => {
    expect(latestBodyweight(weights)).toBe(72);
    expect(latestBodyweight([])).toBeUndefined();
  });
});
