import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ReferenceDataError } from "../reference/types.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { runCli, UsageError } from "./run.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "liftrank-cli-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function run(...args: string[]) {
  const lines: string[] = [];
  runCli([...args, "--db", join(dir, "test.db")], (l) => lines.push(l));
  return lines;
}

const exportFile = `${EXAMPLES_DIR}/hevy-workouts.csv`;

describe("runCli", () => {
  it("loads the reference, imports an export and shows the ranking", () => {
    expect(run("reference", EXAMPLES_DIR)[0]).toMatch(/^Loaded 6 exercises/);

    expect(run("import", exportFile)).toEqual([
      "Added 8, updated 0, unchanged 0",
      "Names no mapping covers (they stay out of the ranking until mapped):",
      "  hevy: Lat Pulldown (Cable)",
    ]);

    const shown = run("show").join("\n");
    expect(shown).toContain("Overall: ");
    expect(shown).toContain("Bench press");
    expect(shown).toContain("Unknown exercises");
    expect(shown).toContain("  Lat Pulldown (Cable)");
  });

  it("counts an unchanged re-import instead of adding again", () => {
    run("reference", EXAMPLES_DIR);
    run("import", exportFile);
    expect(run("import", exportFile)[0]).toBe(
      "Added 0, updated 0, unchanged 8",
    );
  });

  it("says so when no set is stored", () => {
    run("reference", EXAMPLES_DIR);
    expect(run("show")).toEqual(["No set stored yet: import an export first."]);
  });

  it("explains that the reference is missing", () => {
    expect(() => run("show")).toThrow(/not loaded/);
  });

  it("reports an invalid reference directory", () => {
    expect(() => run("reference", dir)).toThrow(ReferenceDataError);
  });

  it.each([
    [[], /No command/],
    [["rank"], /Unknown command/],
    [["import"], /needs a file/],
    [["reference"], /needs a directory/],
    [["show", "extra"], /Too many/],
    [["show", "--nope"], /nope/],
  ])("refuses %j", (args, message) => {
    const attempt = () => {
      runCli(args, () => undefined);
    };
    expect(attempt).toThrow(UsageError);
    expect(attempt).toThrow(message);
  });
});
