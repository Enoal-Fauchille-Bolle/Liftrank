import { describe, expect, test } from "vitest";
import { compareCodePoints } from "./compare.ts";
import { addDays, isoDate, parseIsoDate } from "./dates.ts";
import { compensatedSum, mean } from "./sum.ts";

describe("compensatedSum", () => {
  test("keeps tenths exact where naive addition drifts", () => {
    const tenths = Array.from({ length: 10 }, () => 0.1);
    expect(tenths.reduce((a, b) => a + b, 0)).not.toBe(1);
    expect(compensatedSum(tenths)).toBe(1);
  });

  test("recovers a small term lost between large ones", () => {
    expect(compensatedSum([1e100, 1, -1e100])).toBe(1);
  });

  test("mean rejects an empty list", () => {
    expect(mean([2, 4])).toBe(3);
    expect(() => mean([])).toThrow(RangeError);
  });
});

describe("compareCodePoints", () => {
  test("puts accented capitals after plain letters, whatever the locale", () => {
    expect(["Épaules", "Triceps", "Abdos"].sort(compareCodePoints)).toEqual([
      "Abdos",
      "Triceps",
      "Épaules",
    ]);
  });

  test("orders a prefix first", () => {
    expect(compareCodePoints("Dos", "Dos haut")).toBeLessThan(0);
    expect(compareCodePoints("Dos", "Dos")).toBe(0);
  });

  test("compares characters outside the basic plane by code point", () => {
    expect(compareCodePoints("\u{1F600}", "￿")).toBeGreaterThan(0);
  });
});

describe("dates", () => {
  test("adds days across months and leap years", () => {
    expect(addDays("2028-03-10", -27)).toBe("2028-02-12");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  test("rejects impossible dates", () => {
    expect(isoDate(2028, 2, 29)).toBe("2028-02-29");
    expect(() => isoDate(2026, 2, 29)).toThrow(RangeError);
    expect(() => parseIsoDate("2026-1-05")).toThrow(RangeError);
  });
});
