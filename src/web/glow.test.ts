import { describe, expect, it } from "vitest";
import { GLOW_TARGET, glowMix, glowMixes } from "./glow.ts";
import { SURFACE } from "./style.ts";

describe("glowMixes", () => {
  it("gives the reference colour the strengths picked by eye", () => {
    expect(glowMixes("#a8693a")).toEqual({ light: 33, dark: 40 });
  });

  it("raises a colour close to the card and lowers one far from it", () => {
    expect(glowMixes("#a9b1ba")).toEqual({ light: 61, dark: 26 });
    expect(glowMixes("#f5c400")).toEqual({ light: 47, dark: 21 });
    expect(glowMixes("#1e5bc6")).toEqual({ light: 26, dark: 47 });
  });
});

describe("glowMix", () => {
  it("returns 100 when even the pure colour stays under the target", () => {
    expect(glowMix(SURFACE.light, SURFACE.light, GLOW_TARGET.light)).toBe(100);
  });
});
