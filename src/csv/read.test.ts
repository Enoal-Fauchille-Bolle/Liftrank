import { describe, expect, it } from "vitest";
import { readCsv } from "./read.ts";

describe("readCsv", () => {
  it("reads a file that mixes line endings", () => {
    for (const text of ["a,b\r\n1,2\n3,4\r\n", "a,b\n1,2\r\n3,4\n"]) {
      const problems: string[] = [];
      const table = readCsv("mixed.csv", text, problems);
      expect(problems).toEqual([]);
      expect(table?.rows.map((row) => row.cells)).toEqual([
        { a: "1", b: "2" },
        { a: "3", b: "4" },
      ]);
      expect(table?.rows.map((row) => row.line)).toEqual([2, 3]);
    }
  });
});
