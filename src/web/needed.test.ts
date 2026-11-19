import { describe, expect, it } from "vitest";
import {
  locate,
  rankLabel,
  thresholdsAt,
  type Exercise,
  type RankingData,
} from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { neededChart } from "./needed.ts";

const reference = readReferenceFiles(EXAMPLES_DIR);
const data: RankingData = { ...reference, sets: [] };
const bench = (): Exercise => {
  const exercise = data.exercises.get("Bench press");
  if (exercise === undefined) throw new Error("no bench press in the examples");
  return exercise;
};
const rankOf = (value: number) => {
  const rows = data.standards.get(bench().standard) ?? [];
  const thresholds = thresholdsAt(rows, 70);
  return rankLabel(
    data.scale,
    locate(value, thresholds, data.percentileAnchors),
  ).rank;
};

describe("neededChart", () => {
  it("draws a rising curve from zero to the start of the top rank", () => {
    const chart = neededChart(data, bench(), reference.emblems, undefined);
    if (chart === undefined) throw new Error("expected a chart");
    expect(chart.ranks.map((r) => r.rank)).toEqual(
      data.scale.basis === "percentile"
        ? data.scale.ranks.map((r) => r.name)
        : [],
    );
    expect(chart.ranks[0]?.family).toBe("Iron");
    expect(chart.ranks.at(-1)?.family).toBeNull();
    expect(chart.points[0]).toEqual({ x: 0, value: 0 });
    expect(chart.points.at(-1)?.x).toBe(chart.ranks.length - 1);
    for (const [i, p] of chart.points.entries()) {
      const before = chart.points[i - 1];
      if (before === undefined) continue;
      expect(p.x).toBeGreaterThan(before.x);
      expect(p.value).toBeGreaterThan(before.value);
    }
    // Each rank starts where the ranking enters it.
    for (const r of chart.ranks) {
      if (r.value === null) throw new Error(`${r.rank} is out of reach`);
      expect(rankOf(r.value + 1e-9)).toBe(r.rank);
    }
    expect(chart.current).toBeUndefined();
    expect(chart.next).toBeUndefined();
  });

  it("marks the current performance and the first shown value of the next rank", () => {
    const chart = neededChart(data, bench(), reference.emblems, 80);
    expect(chart?.current).toMatchObject({ rank: "Gold 1", points: 58 });
    const next = chart?.next;
    if (next === undefined) throw new Error("expected a next rank");
    expect(next.rank).toBe("Gold 2");
    // A tenth of a kilogram less would fall short.
    expect(rankOf(next.value)).toBe("Gold 2");
    expect(rankOf(next.value - 0.1)).toBe("Gold 1");
    // Every column: reached up to the current rank, then what is missing, rounded up.
    for (const [i, r] of (chart?.ranks ?? []).entries()) {
      if (r.shown === null) throw new Error(`${r.rank} is out of reach`);
      expect(rankOf(r.shown)).toBe(r.rank);
      if (i <= 9) expect(r.toGo).toBeNull();
      else expect(80 + (r.toGo ?? 0)).toBeGreaterThanOrEqual(r.shown);
    }
  });

  it("puts the top rank in the middle of its column, with no next rank", () => {
    const chart = neededChart(data, bench(), reference.emblems, 500);
    const top = (chart?.ranks.length ?? 0) - 1;
    expect(chart?.current).toMatchObject({ rank: "Titan", index: top });
    expect(chart?.current?.x).toBe(top + 0.5);
    expect(chart?.next).toBeUndefined();
  });

  it("rounds repetitions up to a whole one", () => {
    const pushUp = data.exercises.get("Push-up");
    if (pushUp === undefined) throw new Error("no push-up in the examples");
    const next = neededChart(data, pushUp, reference.emblems, 1)?.next;
    expect(Number.isInteger(next?.value)).toBe(true);
  });

  it("needs a standard and a body weight", () => {
    expect(
      neededChart({ ...data, bodyweights: [] }, bench(), reference.emblems, 80),
    ).toBeUndefined();
    expect(
      neededChart(data, { ...bench(), standard: "" }, reference.emblems, 80),
    ).toBeUndefined();
  });
});
