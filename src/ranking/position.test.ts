import { describe, expect, test } from "vitest";
import {
  locate,
  PERCENTILE_CAP,
  thresholdsAt,
  valueAtLevel,
  valueAtPercentile,
} from "./position.ts";
import {
  ladderPoints,
  rankLabel,
  rankStarts,
  rankStartValues,
} from "./scale.ts";
import type { LevelScale, PercentileScale, RankScale } from "./types.ts";

// Invented values: the real anchors and scales are supplied by each instance.
const anchors = [0, 10, 30, 60, 85, 90];
const thresholds = [20, 40, 60, 80, 100];

describe("thresholdsAt", () => {
  const rows = [
    { bodyweight: 80, thresholds: [30, 50] },
    { bodyweight: 60, thresholds: [10, 30] },
    { bodyweight: 70, thresholds: [20, 40] },
  ];

  test("interpolates between the two closest rows", () => {
    expect(thresholdsAt(rows, 65)).toEqual([15, 35]);
  });

  test("extrapolates from the two lightest or the two heaviest rows", () => {
    expect(thresholdsAt(rows, 50)).toEqual([0, 20]);
    expect(thresholdsAt(rows, 90)).toEqual([40, 60]);
  });

  test("needs two rows", () => {
    expect(() =>
      thresholdsAt([{ bodyweight: 60, thresholds: [1] }], 60),
    ).toThrow(RangeError);
  });
});

describe("locate", () => {
  test("interpolates inside a level", () => {
    expect(locate(10, thresholds, anchors)).toEqual({
      level: 0.5,
      percentile: 5,
    });
    expect(locate(50, thresholds, anchors)).toEqual({
      level: 2.5,
      percentile: 45,
    });
  });

  test("past the last threshold, keeps the last slope up to the cap", () => {
    expect(locate(100, thresholds, anchors)).toEqual({
      level: 5,
      percentile: 90,
    });
    expect(locate(110, thresholds, anchors)).toEqual({
      level: 5,
      percentile: 92.5,
    });
    expect(locate(1000, thresholds, anchors).percentile).toBe(PERCENTILE_CAP);
  });

  test("needs one more anchor than thresholds", () => {
    expect(() => locate(1, thresholds, [0, 10])).toThrow(RangeError);
  });
});

describe("rankLabel", () => {
  const percentileScale: PercentileScale = {
    basis: "percentile",
    ceiling: null,
    ranks: [
      { name: "Wood", share: 25 },
      { name: "Stone", share: 50 },
      { name: "Gem", share: 25 },
    ],
  };

  test("percentile scale: rank owning the percentile, points inside it", () => {
    expect(rankLabel(percentileScale, { level: 0, percentile: 12.5 })).toEqual({
      rank: "Wood",
      points: 50,
    });
    expect(rankLabel(percentileScale, { level: 0, percentile: 50 })).toEqual({
      rank: "Stone",
      points: 50,
    });
    expect(rankLabel(percentileScale, { level: 0, percentile: 99 })).toEqual({
      rank: "Gem",
      points: 0,
    });
  });

  test("percentile scale: shares are normalized and the ceiling stretches the range", () => {
    const doubled = {
      ...percentileScale,
      ranks: percentileScale.ranks.map((r) => ({ ...r, share: r.share * 2 })),
    };
    expect(rankLabel(doubled, { level: 0, percentile: 12.5 })).toEqual({
      rank: "Wood",
      points: 50,
    });
    const stretched = { ...percentileScale, ceiling: 50 };
    expect(rankLabel(stretched, { level: 0, percentile: 25 })).toEqual({
      rank: "Stone",
      points: 50,
    });
    expect(rankLabel(stretched, { level: 0, percentile: 70 })).toEqual({
      rank: "Gem",
      points: 0,
    });
  });

  const levelScale: LevelScale = {
    basis: "level",
    levels: [
      { divisions: ["A1", "A2"] },
      { divisions: ["B1", "B2", "B3", "B4"] },
    ],
    top: "Crown",
  };

  test("level scale: equal divisions inside each level, top rank at the end", () => {
    expect(rankLabel(levelScale, { level: 0.75, percentile: 0 })).toEqual({
      rank: "A2",
      points: 50,
    });
    expect(rankLabel(levelScale, { level: 1.375, percentile: 0 })).toEqual({
      rank: "B2",
      points: 50,
    });
    expect(rankLabel(levelScale, { level: 2, percentile: 0 })).toEqual({
      rank: "Crown",
      points: 0,
    });
  });

  test("ladder points keep the decimals the label truncates", () => {
    // Stone starts at 25 % and owns 50 %: 40 % is 30 % of the way through it.
    expect(
      ladderPoints(percentileScale, { level: 0, percentile: 40 }),
    ).toBeCloseTo(130, 10);
    expect(rankLabel(percentileScale, { level: 0, percentile: 40 })).toEqual({
      rank: "Stone",
      points: 30,
    });
    expect(ladderPoints(percentileScale, { level: 0, percentile: 99 })).toBe(
      200,
    );
    expect(ladderPoints(levelScale, { level: 1.4, percentile: 0 })).toBeCloseTo(
      360,
      10,
    );
    expect(ladderPoints(levelScale, { level: 2, percentile: 0 })).toBe(600);
  });
});

describe("valueAtPercentile and valueAtLevel", () => {
  const values = [0, 5, 10, 25, 40, 55, 79, 80, 100, 110, 130];

  test("undo locate", () => {
    for (const value of values) {
      const position = locate(value, thresholds, anchors);
      expect(
        valueAtPercentile(position.percentile, thresholds, anchors),
      ).toBeCloseTo(value, 9);
      if (value < 100) {
        expect(valueAtLevel(position.level, thresholds)).toBeCloseTo(value, 9);
      }
    }
  });

  test("stop at the cap and at the top level", () => {
    expect(
      valueAtPercentile(PERCENTILE_CAP, thresholds, anchors),
    ).not.toBeNull();
    expect(
      valueAtPercentile(PERCENTILE_CAP + 0.001, thresholds, anchors),
    ).toBeNull();
    expect(valueAtLevel(5, thresholds)).toBe(100);
    expect(valueAtLevel(7, thresholds)).toBe(100);
  });
});

describe("rankStarts and rankStartValues", () => {
  // Shares summing to 99, brought back to 100 as the forward reading does.
  const ranks = [
    { name: "A", share: 30 },
    { name: "B", share: 30 },
    { name: "C", share: 30 },
    { name: "D", share: 9 },
  ];
  const level: LevelScale = {
    basis: "level",
    levels: [
      { divisions: ["a1", "a2"] },
      { divisions: ["b1"] },
      { divisions: ["c1", "c2", "c3"] },
      { divisions: ["d1"] },
      { divisions: ["e1"] },
    ],
    top: "T",
  };
  const scales: [string, RankScale][] = [
    ["a percentile scale", { basis: "percentile", ceiling: null, ranks }],
    [
      "a percentile scale with a ceiling",
      { basis: "percentile", ceiling: 90, ranks },
    ],
    ["a level scale", level],
  ];

  test("start each rank where the forward reading enters it", () => {
    const starts = rankStarts({ basis: "percentile", ceiling: 90, ranks });
    const expected = [0, (30 / 99) * 90, (60 / 99) * 90, (90 / 99) * 90];
    expect(starts).toHaveLength(expected.length);
    for (const [i, x] of expected.entries()) {
      expect(starts[i]?.start).toBeCloseTo(x, 9);
    }
    expect(rankStarts(level).map((r) => r.start)).toEqual([
      0,
      0.5,
      1,
      2,
      2 + 1 / 3,
      2 + 2 / 3,
      3,
      4,
      5,
    ]);
  });

  test.each(scales)(
    "give values that rank back into each rank on %s",
    (_, scale) => {
      const starts = rankStartValues(scale, thresholds, anchors);
      for (const [i, { rank, value }] of starts.entries()) {
        if (value === null) throw new Error(`${rank} is out of reach`);
        expect(
          rankLabel(scale, locate(value + 1e-9, thresholds, anchors)).rank,
        ).toBe(rank);
        if (i > 0) {
          const below = rankLabel(
            scale,
            locate(value - 1e-6, thresholds, anchors),
          );
          expect(below.rank).toBe(starts[i - 1]?.rank);
        }
      }
    },
  );
});
