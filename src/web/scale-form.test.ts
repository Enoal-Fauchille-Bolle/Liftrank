import { describe, expect, it } from "vitest";
import type { PercentileScale } from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { scaleNames } from "./level-form.ts";
import {
  AT_TOP,
  emptyZone,
  listOrder,
  movedRank,
  NEW_FAMILY,
  newRankTyped,
  OTHER_COLOR,
  rankTyped,
  readCeiling,
  readRank,
  scaleColors,
  scaleFamilies,
  splitFamily,
  switchedScale,
  switchTyped,
  TOP_ZONE,
  withoutRank,
  withRank,
  type RankRead,
  type RankTyped,
  type ScalePart,
} from "./scale-form.ts";

// The example scale: 25 ranks from Iron 1 (7.6 %) to Titan, in families of three.
const { scale, emblems } = readReferenceFiles(EXAMPLES_DIR);
const part: ScalePart = { scale, emblems };
const ranks = (p: ScalePart) => (p.scale as PercentileScale).ranks;
const read = (typed: RankTyped): RankRead => {
  const rank = readRank(typed, part);
  if ("field" in rank) throw new Error(rank.message);
  return rank;
};

describe("the rank form", () => {
  it("lists the ranks from the highest and fills a saved rank's form", () => {
    expect(listOrder(scale).slice(0, 2)).toEqual(["Titan", "Champion 3"]);
    expect(listOrder(scale).at(-1)).toBe("Iron 1");
    expect(rankTyped(part, "Iron 2")).toEqual({
      original: "Iron 2",
      name: "Iron 2",
      share: "7,3",
      zone: "",
      color: "#6b7076",
      otherColor: "",
      dots: "",
      family: "Iron",
      newFamily: "",
      after: "Iron 3",
    });
    expect(rankTyped(part, "Titan").after).toBe(AT_TOP);
    expect(rankTyped(part, "Titan").dots).toBe("8");
  });

  it("offers each colour once, with its ranks, and each family once", () => {
    const iron = scaleColors(part).find((c) => c.color === "#6b7076");
    expect(iron?.ranks).toEqual(["Iron 3", "Iron 2", "Iron 1"]);
    expect(scaleFamilies(part).at(-1)).toBe("Iron");
    expect(new Set(scaleFamilies(part)).size).toBe(scaleFamilies(part).length);
  });

  it("refuses an empty or taken name, a share of 0 and a bad colour", () => {
    const typed = { ...newRankTyped(scale), name: "Mythic", share: "1" };
    const problem = (t: RankTyped) => {
      const r = readRank(t, part);
      return "field" in r ? r.field : undefined;
    };
    expect(problem({ ...typed, name: " " })).toBe("name");
    expect(problem({ ...typed, name: "Titan" })).toBe("name");
    expect(problem({ ...typed, share: "0" })).toBe("share");
    expect(problem({ ...typed, share: "abc" })).toBe("share");
    expect(problem({ ...typed, color: OTHER_COLOR, otherColor: "red" })).toBe(
      "color",
    );
    expect(problem({ ...typed, family: NEW_FAMILY })).toBe("family");
    expect(problem({ ...typed, after: "Nobody" })).toBe("after");
    // A saved rank keeps its own name.
    expect(problem(rankTyped(part, "Titan"))).toBeUndefined();
  });

  it("adds a rank above the highest, with its emblem", () => {
    const typed = {
      ...newRankTyped(scale),
      name: "Mythic",
      share: "0,5",
      color: OTHER_COLOR,
      otherColor: "#AA00FF",
      dots: "3",
      family: NEW_FAMILY,
      newFamily: "Legends",
    };
    const next = withRank(part, typed, read(typed));
    expect(ranks(next).at(-1)).toEqual({ name: "Mythic", share: 0.5 });
    expect(ranks(next)).toHaveLength(26);
    expect(next.emblems.get("Mythic")).toEqual({
      color: "#aa00ff",
      dots: 3,
      family: "Legends",
    });
  });

  it("renames a rank in place, its emblem following, and moves it with « Placer après »", () => {
    const renamed = { ...rankTyped(part, "Iron 2"), name: "Fer 2" };
    const next = withRank(part, renamed, read(renamed));
    expect(ranks(next)[1]).toEqual({ name: "Fer 2", share: 7.3 });
    expect(next.emblems.get("Fer 2")?.family).toBe("Iron");
    expect(next.emblems.has("Iron 2")).toBe(false);

    // Placed after Iron 2 in the list (highest first): just below it on the ladder.
    const moved = { ...rankTyped(part, "Iron 3"), after: "Iron 2" };
    const lower = withRank(part, moved, read(moved));
    expect(
      ranks(lower)
        .slice(0, 3)
        .map((r) => r.name),
    ).toEqual(["Iron 1", "Iron 3", "Iron 2"]);
  });

  it("drops the emblem of a rank left with no colour, dots or family", () => {
    const typed = { ...rankTyped(part, "Iron 1"), color: "", family: "" };
    expect(withRank(part, typed, read(typed)).emblems.has("Iron 1")).toBe(
      false,
    );
  });

  it("swaps a rank with its neighbour, « up » towards the highest", () => {
    const up = movedRank(part, "Iron 1", "up");
    expect(
      ranks(up)
        .slice(0, 2)
        .map((r) => r.name),
    ).toEqual(["Iron 2", "Iron 1"]);
    expect(movedRank(part, "Titan", "up")).toBe(part);
    expect(movedRank(part, "Iron 1", "down")).toBe(part);
    // Iron 3 below Bronze 1 splits both families.
    expect(splitFamily(part)).toBeUndefined();
    expect(splitFamily(movedRank(part, "Iron 3", "up"))).toBe("Iron");
  });
});

describe("a level scale", () => {
  // Two levels: zone 0 below level 1, zone 1 between levels 1 and 2, then the top.
  const level: ScalePart = {
    scale: {
      basis: "level",
      levels: [{ divisions: ["A1", "A2"] }, { divisions: ["B1"] }],
      top: "Top",
    },
    emblems: new Map([["Top", { color: "#ffd700", dots: null, family: null }]]),
  };
  const readLevel = (typed: RankTyped): RankRead => {
    const rank = readRank(typed, level);
    if ("field" in rank) throw new Error(rank.message);
    return rank;
  };
  const levelsOf = (p: ScalePart) =>
    p.scale.basis === "level" ? p.scale.levels.map((l) => l.divisions) : [];

  it("puts a new rank at the head of the highest zone, below the top rank", () => {
    const typed = { ...newRankTyped(level.scale), name: "B2" };
    expect(typed.zone).toBe("1");
    const next = withRank(level, typed, readLevel(typed));
    expect(levelsOf(next)).toEqual([
      ["A1", "A2"],
      ["B1", "B2"],
    ]);
  });

  it("moves a rank to another zone, placed after a rank of that zone", () => {
    const typed = { ...rankTyped(level, "A1"), zone: "1", after: "B1" };
    expect(rankTyped(level, "A1")).toMatchObject({ zone: "0", after: "A2" });
    const next = withRank(level, typed, readLevel(typed));
    expect(levelsOf(next)).toEqual([["A2"], ["A1", "B1"]]);
    const other = readRank({ ...typed, after: "A2" }, level);
    expect(other).toHaveProperty("field", "after");
  });

  it("renames the top rank, which has no zone", () => {
    const typed = { ...rankTyped(level, "Top"), name: "Summit" };
    expect(rankTyped(level, "Top").zone).toBe("");
    const next = withRank(level, typed, readLevel(typed));
    expect(next.scale).toMatchObject({ top: "Summit" });
    expect(next.emblems.get("Summit")?.color).toBe("#ffd700");
    expect(levelsOf(next)).toEqual(levelsOf(level));
  });

  it("swaps across zones with each zone keeping its count, and finds an empty zone", () => {
    expect(levelsOf(movedRank(level, "A2", "up"))).toEqual([
      ["A1", "B1"],
      ["A2"],
    ]);
    expect(movedRank(level, "B1", "up")).toBe(level);
    expect(emptyZone(withoutRank(level, "B1").scale)).toBe(1);
    expect(emptyZone(withoutRank(level, "A1").scale)).toBeUndefined();
  });
});

describe("changing the type", () => {
  it("spreads the ranks over the zones, the highest on top, and back with shares", () => {
    const typed = switchTyped(part, 5);
    expect(typed.ranks[0]).toBe("Titan");
    expect(typed.values[0]).toBe(TOP_ZONE);
    expect(typed.values.at(-1)).toBe("0");
    const level = switchedScale(part, typed, 5);
    if ("field" in level) throw new Error(level.message);
    if (level.scale.basis !== "level") throw new Error("not a level scale");
    expect(level.scale.top).toBe("Titan");
    expect(level.scale.levels.map((l) => l.divisions.length)).toEqual([
      5, 5, 5, 5, 4,
    ]);
    expect(level.scale.levels[0]?.divisions[0]).toBe("Iron 1");
    expect(level.emblems).toBe(part.emblems);

    const back = switchTyped(level, 5);
    expect(back.values.every((v) => v === "")).toBe(true);
    expect(switchedScale(level, back, 5)).toHaveProperty("field", "share");
    const shares = { ...back, values: back.ranks.map(() => "4") };
    const percentile = switchedScale(level, shares, 5);
    if ("field" in percentile) throw new Error(percentile.message);
    expect(ranks(percentile).map((r) => r.name)).toEqual(scaleNames(scale));
    expect(percentile.scale).toMatchObject({ ceiling: null });
  });

  it("needs one top rank and a rank in every zone", () => {
    const typed = switchTyped(part, 5);
    const twoTops = {
      ...typed,
      values: [TOP_ZONE, TOP_ZONE, ...typed.values.slice(2)],
    };
    expect(switchedScale(part, twoTops, 5)).toHaveProperty("field", "zone");
    const empty = {
      ...typed,
      values: typed.values.map((v) => (v === "4" ? "3" : v)),
    };
    expect(switchedScale(part, empty, 5)).toHaveProperty("field", "zone");
  });
});

describe("the ceiling", () => {
  it("reads none, a level's percentile or another value up to 100", () => {
    expect(readCeiling("none", "")).toBeNull();
    expect(readCeiling("97", "")).toBe(97);
    expect(readCeiling("other", "99,5")).toBe(99.5);
    expect(readCeiling("other", "0")).toHaveProperty("field", "ceiling");
    expect(readCeiling("other", "101")).toHaveProperty("field", "ceiling");
  });
});
