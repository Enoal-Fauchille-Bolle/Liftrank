import { describe, expect, it } from "vitest";
import {
  isIsoDate,
  parseBodyweight,
  parseBodyweightDate,
} from "./bodyweight-form.ts";

describe("isIsoDate", () => {
  it("accepts real dates only", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("26-01-01")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
});

describe("parseBodyweightDate", () => {
  it("refuses a date after today", () => {
    expect(parseBodyweightDate(" 2026-11-15", "2026-11-15")).toEqual({
      date: "2026-11-15",
    });
    expect(parseBodyweightDate("2026-11-16", "2026-11-15")).toEqual({
      problem: "date_future",
    });
    expect(parseBodyweightDate("15/11/2026", "2026-11-15")).toEqual({
      problem: "date_invalid",
    });
  });
});

describe("parseBodyweight", () => {
  it("takes kg from 1 to 500, to a tenth, with a dot or a comma", () => {
    expect(parseBodyweight("68")).toBe(68);
    expect(parseBodyweight(" 68.5 ")).toBe(68.5);
    expect(parseBodyweight("68,5")).toBe(68.5);
    expect(parseBodyweight("1")).toBe(1);
    expect(parseBodyweight("500")).toBe(500);
    for (const typed of ["", "0.9", "500.1", "68.25", "-68", "abc", "1e2"]) {
      expect(parseBodyweight(typed)).toBe("weight_invalid");
    }
  });
});
