import { describe, expect, it } from "vitest";
import { num } from "./cells.ts";

describe("num", () => {
  it("accepts plain decimal numbers", () => {
    for (const [cell, value] of [
      ["80", 80],
      ["-5", -5],
      ["82.5", 82.5],
      ["007", 7],
      ["0", 0],
    ] as const) {
      expect(num.parse(cell)).toBe(value);
    }
  });

  it("refuses other forms that Number() would take", () => {
    for (const cell of [
      "",
      "1e3",
      "0x10",
      ".5",
      "5.",
      "+5",
      "1,5",
      "Infinity",
      "- 5",
    ]) {
      expect(num.safeParse(cell).success).toBe(false);
    }
  });
});
