import { describe, expect, it } from "vitest";
import type { Exercise, StandardRow } from "../ranking/index.ts";
import { cellId, cellsText, partCells, type Cells } from "./cells.ts";
import { FILES, type StoredFile } from "./enums.ts";
import {
  applyMergeChoices,
  mergeReferenceFiles,
  type MergeChange,
  type MergeSides,
  type Side,
} from "./merge.ts";

/** Exercises written `name:muscle`, the other columns fixed. */
function exercises(...rows: string[]): Cells {
  const list = rows.map((row): Exercise => {
    const [name = "", muscle = ""] = row.split(":");
    return { name, muscle, standard: "", measure: "1rm", mapping: "exact" };
  });
  return partCells(FILES.exercises, {
    exercises: new Map(list.map((e) => [e.name, e])),
  });
}

function merge(file: StoredFile, last: Cells, yours: Cells, theirs: Cells) {
  return mergeReferenceFiles(new Map([[file, { last, yours, file: theirs }]]));
}

/** Each change as `id → outcome`, easier to read in a test. */
const outcomes = (changes: readonly MergeChange[]) =>
  Object.fromEntries(changes.map((c) => [c.id, c.outcome]));

/** The merged text of one file. */
function result(
  file: StoredFile,
  sides: MergeSides,
  choices: [string, Side][] = [],
) {
  const merged = applyMergeChoices(
    mergeReferenceFiles(new Map([[file, sides]])),
    new Map(choices),
  );
  if (!merged.ok) throw new Error(merged.unresolved.join(", "));
  return cellsText(file, merged.files.get(file) ?? new Map());
}

const muscle = (name: string) =>
  `cell:${FILES.exercises}:${cellId(name, "", "muscle")}`;
const row = (name: string) => `row:${FILES.exercises}:${name}\u0000`;

describe("mergeReferenceFiles, keyed files", () => {
  const last = exercises("Bench press:Chest", "Squat:Legs");

  it("takes a cell changed in the file only", () => {
    const m = merge(
      FILES.exercises,
      last,
      last,
      exercises("Bench press:Pecs", "Squat:Legs"),
    );
    expect(outcomes(m.changes)).toEqual({ [muscle("Bench press")]: "file" });
  });

  it("keeps a cell changed by hand only", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Bench press:Pecs", "Squat:Legs"),
      last,
    );
    expect(outcomes(m.changes)).toEqual({ [muscle("Bench press")]: "yours" });
  });

  it("finds no conflict in the same change on both sides", () => {
    const both = exercises("Bench press:Pecs", "Squat:Legs");
    const m = merge(FILES.exercises, last, both, both);
    expect(outcomes(m.changes)).toEqual({ [muscle("Bench press")]: "same" });
  });

  it("finds a conflict in different changes", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Bench press:Pecs", "Squat:Legs"),
      exercises("Bench press:Torso", "Squat:Legs"),
    );
    expect(outcomes(m.changes)).toEqual({
      [muscle("Bench press")]: "conflict",
    });
  });

  it("adds a row new in the file", () => {
    const m = merge(
      FILES.exercises,
      last,
      last,
      exercises("Bench press:Chest", "Squat:Legs", "Dips:Chest"),
    );
    expect(outcomes(m.changes)).toEqual({ [row("Dips")]: "file" });
  });

  it("keeps a row added by hand", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Bench press:Chest", "Squat:Legs", "Dips:Chest"),
      last,
    );
    expect(outcomes(m.changes)).toEqual({ [row("Dips")]: "yours" });
  });

  it("keeps a row deleted by hand that the file did not change", () => {
    const m = merge(FILES.exercises, last, exercises("Squat:Legs"), last);
    expect(outcomes(m.changes)).toEqual({ [row("Bench press")]: "yours" });
  });

  it("deletes a row the file deleted and the hand did not change", () => {
    const m = merge(FILES.exercises, last, last, exercises("Squat:Legs"));
    expect(outcomes(m.changes)).toEqual({ [row("Bench press")]: "file" });
  });

  it("finds a conflict in a row deleted by hand and edited in the file", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Squat:Legs"),
      exercises("Bench press:Pecs", "Squat:Legs"),
    );
    expect(outcomes(m.changes)).toEqual({ [row("Bench press")]: "conflict" });
  });

  it("finds a conflict in a row deleted in the file and edited by hand", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Bench press:Pecs", "Squat:Legs"),
      exercises("Squat:Legs"),
    );
    expect(outcomes(m.changes)).toEqual({ [row("Bench press")]: "conflict" });
  });

  it("shows nothing for a row deleted on both sides", () => {
    const both = exercises("Squat:Legs");
    expect(merge(FILES.exercises, last, both, both).changes).toEqual([]);
  });

  it("compares cell by cell a row added on both sides", () => {
    const same = exercises("Bench press:Chest", "Squat:Legs", "Dips:Chest");
    expect(outcomes(merge(FILES.exercises, last, same, same).changes)).toEqual({
      [muscle("Dips")]: "same",
      [`cell:${FILES.exercises}:${cellId("Dips", "", "standard")}`]: "same",
      [`cell:${FILES.exercises}:${cellId("Dips", "", "measure")}`]: "same",
      [`cell:${FILES.exercises}:${cellId("Dips", "", "mapping")}`]: "same",
    });
    const other = exercises("Bench press:Chest", "Squat:Legs", "Dips:Triceps");
    const m = merge(FILES.exercises, last, same, other);
    expect(
      m.changes.filter((c) => c.outcome === "conflict").map((c) => c.id),
    ).toEqual([muscle("Dips")]);
  });

  it("merges a first file over data typed by hand against an empty last file", () => {
    const m = merge(
      FILES.exercises,
      new Map(),
      exercises("Dips:Chest"),
      exercises("Squat:Legs"),
    );
    expect(outcomes(m.changes)).toEqual({
      [row("Squat")]: "file",
      [row("Dips")]: "yours",
    });
  });

  it("shows nothing when the file equals the saved data and the last file", () => {
    expect(merge(FILES.exercises, last, last, last).changes).toEqual([]);
  });

  it("matches exercise names by source and name", () => {
    const names = (exercise: string) =>
      partCells(FILES.exerciseNames, {
        exerciseNames: [
          { source: "hevy", name: "Bench Press (Barbell)", exercise },
          {
            source: "liftrank",
            name: "Bench Press (Barbell)",
            exercise: "Bench press",
          },
        ],
      });
    const m = merge(
      FILES.exerciseNames,
      names("Bench press"),
      names("Flat bench"),
      names("Bench press"),
    );
    expect(outcomes(m.changes)).toEqual({
      [`cell:${FILES.exerciseNames}:${cellId("hevy", "Bench Press (Barbell)", "exercise")}`]:
        "yours",
    });
  });

  it("matches empty weights by equipment", () => {
    const weights = (kg: number) =>
      partCells(FILES.emptyWeights, {
        emptyWeights: new Map([
          ["EZ bar", kg],
          ["Trap bar", 25],
        ]),
      });
    const m = merge(FILES.emptyWeights, weights(8), weights(8), weights(9));
    expect(outcomes(m.changes)).toEqual({
      [`cell:${FILES.emptyWeights}:${cellId("EZ bar", "", "weight_kg")}`]:
        "file",
    });
  });

  it("matches thresholds by standard and body weight", () => {
    const m = merge(
      FILES.standards,
      standards(5),
      standards(5, 90),
      standards(5),
    );
    expect(outcomes(m.changes)).toEqual({
      [`cell:${FILES.standards}:${cellId("bench-press", "80", "level_3")}`]:
        "yours",
    });
  });
});

/** Thresholds of `levels` levels; `level3` replaces level_3 of the 80 kg row. */
function standards(levels: number, level3?: number): Cells {
  const row = (bodyweight: number): StandardRow => ({
    bodyweight,
    thresholds: Array.from({ length: levels }, (_, i) =>
      i === 2 && bodyweight === 80 && level3 !== undefined
        ? level3
        : (i + 1) * bodyweight,
    ),
  });
  return partCells(FILES.standards, {
    standards: new Map([["bench-press", [row(60), row(80)]]]),
  });
}

function anchors(...values: number[]): Cells {
  return partCells(FILES.percentileAnchors, { percentileAnchors: values });
}

describe("mergeReferenceFiles, block files", () => {
  const rules = (...exercises: string[]) =>
    partCells(FILES.loadRules, {
      loadRules: exercises.map((exercise) => ({
        exercise,
        from: "2026-01-01",
        until: null,
        entry: { kind: "as_entered" },
      })),
    });
  const block = `block:${FILES.loadRules}`;
  const last = rules("Squat", "Bench press");

  it("takes a block changed in the file only", () => {
    const m = merge(FILES.loadRules, last, last, rules("Squat"));
    expect(outcomes(m.changes)).toEqual({ [block]: "file" });
  });

  it("keeps a block changed by hand only", () => {
    const m = merge(FILES.loadRules, last, rules("Squat"), last);
    expect(outcomes(m.changes)).toEqual({ [block]: "yours" });
  });

  it("finds no conflict in the same change on both sides", () => {
    const m = merge(FILES.loadRules, last, rules("Squat"), rules("Squat"));
    expect(outcomes(m.changes)).toEqual({ [block]: "same" });
  });

  it("finds a conflict in different changes", () => {
    const m = merge(
      FILES.loadRules,
      last,
      rules("Squat"),
      rules("Bench press"),
    );
    expect(outcomes(m.changes)).toEqual({ [block]: "conflict" });
  });

  it("tells an empty last file from an unchanged one", () => {
    const m = merge(FILES.loadRules, new Map(), last, last);
    expect(outcomes(m.changes)).toEqual({ [block]: "same" });
  });
});

describe("mergeReferenceFiles, number of levels", () => {
  const both = `block:${FILES.standards}+${FILES.percentileAnchors}`;
  const sent = (
    thresholds: MergeSides,
    anchorSides?: MergeSides,
  ): ReadonlyMap<StoredFile, MergeSides> =>
    new Map([
      [FILES.standards, thresholds],
      ...(anchorSides ? [[FILES.percentileAnchors, anchorSides] as const] : []),
    ]);
  const five = anchors(0, 10, 30, 60, 85, 97);
  const six = anchors(0, 5, 20, 45, 75, 92, 99);

  it("takes a new level from the file when nothing was edited by hand", () => {
    const m = mergeReferenceFiles(
      sent(
        { last: standards(5), yours: standards(5), file: standards(6) },
        { last: five, yours: five, file: six },
      ),
    );
    expect(outcomes(m.changes)).toEqual({ [both]: "file" });
    const merged = applyMergeChoices(m);
    expect(merged.ok && merged.files.get(FILES.percentileAnchors)).toEqual(six);
    expect(merged.ok && merged.files.get(FILES.standards)).toEqual(
      standards(6),
    );
  });

  it("finds a conflict when a value was edited by hand and the file adds a level", () => {
    const m = mergeReferenceFiles(
      sent(
        { last: standards(5), yours: standards(5, 90), file: standards(6) },
        { last: five, yours: five, file: six },
      ),
    );
    expect(outcomes(m.changes)).toEqual({ [both]: "conflict" });
  });

  it("keeps a level added by hand when the file did not change", () => {
    const m = mergeReferenceFiles(
      sent(
        { last: standards(5), yours: standards(6), file: standards(5) },
        { last: five, yours: six, file: five },
      ),
    );
    expect(outcomes(m.changes)).toEqual({ [both]: "yours" });
  });

  it("counts the saved anchors on the file's side when the thresholds come alone", () => {
    const m = mergeReferenceFiles(
      sent({ last: standards(5), yours: standards(5), file: standards(6) }),
      { last: five, yours: five },
    );
    expect(outcomes(m.changes)).toEqual({ [both]: "file" });
    const merged = applyMergeChoices(m);
    // Only the file sent is replaced; the checks then refuse six levels with five anchors.
    expect(merged.ok && [...merged.files.keys()]).toEqual([FILES.standards]);
  });

  it("merges thresholds cell by cell and anchors as a block when the levels stay", () => {
    const m = mergeReferenceFiles(
      sent(
        { last: standards(5), yours: standards(5, 90), file: standards(5) },
        { last: five, yours: five, file: anchors(0, 10, 30, 60, 85, 98) },
      ),
    );
    expect(outcomes(m.changes)).toEqual({
      [`cell:${FILES.standards}:${cellId("bench-press", "80", "level_3")}`]:
        "yours",
      [`block:${FILES.percentileAnchors}`]: "file",
    });
  });
});

describe("applyMergeChoices", () => {
  const last = exercises("Bench press:Chest", "Squat:Legs");

  it("refuses while a conflict has no side picked", () => {
    const m = merge(
      FILES.exercises,
      last,
      exercises("Bench press:Pecs", "Squat:Legs"),
      exercises("Bench press:Torso", "Squat:Legs"),
    );
    expect(applyMergeChoices(m)).toEqual({
      ok: false,
      unresolved: [muscle("Bench press")],
    });
    const picked = applyMergeChoices(
      m,
      new Map([[muscle("Bench press"), "yours"]]),
    );
    expect(picked.ok).toBe(true);
  });

  it("brings back a row deleted by hand when the automatic result is overturned", () => {
    const sides = { last, yours: exercises("Squat:Legs"), file: last };
    expect(result(FILES.exercises, sides)).toBe(
      "name,muscle,standard,measure,mapping\nSquat,Legs,,1rm,exact\n",
    );
    expect(result(FILES.exercises, sides, [[row("Bench press"), "file"]])).toBe(
      "name,muscle,standard,measure,mapping\nBench press,Chest,,1rm,exact\nSquat,Legs,,1rm,exact\n",
    );
  });

  it("takes each side's cell as chosen", () => {
    const sides = {
      last,
      yours: exercises("Bench press:Pecs", "Squat:Legs"),
      file: exercises("Bench press:Chest", "Squat:Quads"),
    };
    expect(result(FILES.exercises, sides)).toContain("Bench press,Pecs,");
    expect(result(FILES.exercises, sides)).toContain("Squat,Quads,");
    expect(
      result(FILES.exercises, sides, [[muscle("Squat"), "yours"]]),
    ).toContain("Squat,Legs,");
  });

  it("keeps the file's order, each row added by hand after the row it followed", () => {
    const sides = {
      last: exercises("Bench press:Chest", "Squat:Legs", "Deadlift:Back"),
      yours: exercises(
        "Bench press:Chest",
        "Incline bench:Chest",
        "Squat:Legs",
        "Deadlift:Back",
      ),
      file: exercises(
        "Bench press:Chest",
        "Overhead press:Shoulders",
        "Squat:Legs",
        "Deadlift:Back",
        "Barbell row:Back",
      ),
    };
    const names = result(FILES.exercises, sides)
      .split("\n")
      .slice(1, -1)
      .map((line) => line.split(",")[0]);
    expect(names).toEqual([
      "Bench press",
      "Incline bench",
      "Overhead press",
      "Squat",
      "Deadlift",
      "Barbell row",
    ]);
  });

  it("puts a row added by hand first when no row before it is kept", () => {
    const sides = {
      last: exercises("Bench press:Chest", "Squat:Legs"),
      yours: exercises("Bench press:Chest", "Dips:Chest", "Squat:Legs"),
      file: exercises("Squat:Legs"),
    };
    expect(result(FILES.exercises, sides)).toBe(
      "name,muscle,standard,measure,mapping\nDips,Chest,,1rm,exact\nSquat,Legs,,1rm,exact\n",
    );
  });

  it("takes the chosen block", () => {
    const sides = {
      last: anchors(0, 50, 100),
      yours: anchors(0, 40, 100),
      file: anchors(0, 60, 100),
    };
    expect(
      result(FILES.percentileAnchors, sides, [
        [`block:${FILES.percentileAnchors}`, "file"],
      ]),
    ).toBe("[0, 60, 100]\n");
  });
});
