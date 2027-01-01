import { describe, expect, it } from "vitest";
import { readRates } from "./assistant-rates-form.ts";

const read = (input: string, output: string) =>
  readRates({ model: "small", input, output });

describe("readRates", () => {
  it("takes a comma or a point, and zero for a model at home", () => {
    expect(read("0,075", " 15.5 ")).toEqual({
      rates: { input: 0.075, output: 15.5 },
    });
    expect(read("0", "0")).toEqual({ rates: { input: 0, output: 0 } });
  });

  it("forgets the rates when both fields are empty", () => {
    expect(read("", " ")).toEqual({ rates: undefined });
  });

  it("points to the first field to correct", () => {
    expect(read("", "15")).toBe("input");
    expect(read("3 $", "15")).toBe("input");
    expect(read("3", "")).toBe("output");
    expect(read("3", "10001")).toBe("output");
  });
});
