import { describe, expect, it } from "vitest";
import { endLabelY, seriesLook } from "./history.tsx";

// An end point at x 346, y 100, on a plot whose bottom edge is at y 176.
const at = (y: number, ...before: number[]) => {
  const line = [...before, y].map((h, i, all) => ({
    x: 346 - (all.length - 1 - i) * 40,
    y: h,
  }));
  return endLabelY(346, y, true, line, 176);
};

describe("endLabelY", () => {
  it("puts the label above a line that rises into the point", () => {
    expect(at(100, 160, 140)).toBe(90);
  });

  it("puts the label below a line that falls into the point", () => {
    expect(at(100, 40, 60)).toBe(120);
  });

  it("keeps the label above a flat line or one on both sides", () => {
    expect(at(100, 100, 100)).toBe(90);
    expect(at(100, 60, 150)).toBe(90);
  });

  it("uses the other side when the free one has no room", () => {
    // Too close to the bottom edge to go below, too close to the top to go above.
    expect(at(170, 40, 60)).toBe(160);
    expect(at(15, 160, 140)).toBe(35);
  });
});

describe("seriesLook", () => {
  it("gives the eight colours in order, then the same again dashed", () => {
    expect(seriesLook(0)).toEqual({
      class: "",
      style: "--series:var(--series-1)",
    });
    expect(seriesLook(7)).toEqual({
      class: "",
      style: "--series:var(--series-8)",
    });
    expect(seriesLook(8)).toEqual({
      class: "dashed",
      style: "--series:var(--series-1)",
    });
    expect(seriesLook(15).style).toBe("--series:var(--series-8)");
  });

  it("draws the line without a colour place thick, in the text colour", () => {
    expect(seriesLook(undefined)).toEqual({
      class: "strong",
      style: undefined,
    });
  });
});
