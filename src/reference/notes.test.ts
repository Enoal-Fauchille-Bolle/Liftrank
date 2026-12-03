import { describe, expect, it } from "vitest";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { cellId, partCells, sameCells, type Cells } from "./cells.ts";
import { FILES, STORED_FILES, type StoredFile } from "./enums.ts";
import { readReferenceFiles } from "./files.ts";
import { diffNotes, undoNotes } from "./notes.ts";
import type { ReferenceParts } from "./types.ts";

const data = readReferenceFiles(EXAMPLES_DIR);
const examples: ReferenceParts = {
  exercises: data.exercises,
  exerciseNames: data.exerciseNames,
  loadRules: data.loadRules,
  emptyWeights: data.emptyWeights,
  standards: data.standards,
  percentileAnchors: data.percentileAnchors,
  scale: { scale: data.scale, emblems: data.emblems },
};

/** A copy of `cells` with some cells set, or removed with `undefined`. */
function edit(cells: Cells, changes: [string, string | null | undefined][]) {
  const out = new Map(cells);
  for (const [id, value] of changes) {
    if (value === undefined) out.delete(id);
    else out.set(id, value);
  }
  return out;
}

/** Notes as short lines, easier to read in a test. */
const lines = (file: StoredFile, last: Cells, current: Cells) =>
  diffNotes(file, last, current).map(
    (n) =>
      `${n.rowKey} | ${n.rowKey2} | ${n.field} | ${n.kind} | ${String(n.original)}`,
  );

const exercises = partCells(FILES.exercises, examples);

describe("diffNotes", () => {
  it("writes nothing when the data equals the last file", () => {
    for (const file of STORED_FILES) {
      const cells = partCells(file, examples);
      expect(diffNotes(file, cells, cells)).toEqual([]);
    }
  });

  it("keeps the value of a cell before its first edit", () => {
    const once = edit(exercises, [
      [cellId("Bench press", "", "muscle"), "Pecs"],
    ]);
    const twice = edit(once, [[cellId("Bench press", "", "muscle"), "Torso"]]);
    expect(lines(FILES.exercises, exercises, twice)).toEqual([
      "Bench press |  | muscle | changed | Chest",
    ]);
  });

  it("drops the note of a cell set back to its value", () => {
    const back = edit(exercises, [
      [cellId("Bench press", "", "muscle"), "Chest"],
    ]);
    expect(lines(FILES.exercises, exercises, back)).toEqual([]);
  });

  it("notes a renamed exercise as a deleted row and an added row", () => {
    const renamed = new Map(
      [...exercises].map(([id, value]) => [
        id.replace("Bench press\u0000", "Flat bench\u0000"),
        value,
      ]),
    );
    expect(lines(FILES.exercises, exercises, renamed)).toEqual([
      "Bench press |  | muscle | deleted | Chest",
      "Bench press |  | standard | deleted | bench-press",
      "Bench press |  | measure | deleted | 1rm",
      "Bench press |  | mapping | deleted | exact",
      "Flat bench |  |  | added | null",
    ]);
  });

  it("notes each column of a deleted row with its last value", () => {
    const deleted = edit(exercises, [
      [cellId("Plank", "", "muscle"), undefined],
      [cellId("Plank", "", "standard"), undefined],
      [cellId("Plank", "", "measure"), undefined],
      [cellId("Plank", "", "mapping"), undefined],
    ]);
    expect(lines(FILES.exercises, exercises, deleted)).toContain(
      "Plank |  | muscle | deleted | Abs",
    );
  });

  it("notes a level added by hand as a cell the last file did not hold", () => {
    const standards = partCells(FILES.standards, examples);
    const added = edit(standards, [
      [cellId("bench-press", "80", "level_6"), "170"],
    ]);
    expect(lines(FILES.standards, standards, added)).toEqual([
      "bench-press | 80 | level_6 | changed | null",
    ]);
  });

  it("keeps the whole last block when a block file changes", () => {
    const anchors = partCells(FILES.percentileAnchors, examples);
    const changed = edit(anchors, [[cellId("1", "", ""), "10"]]);
    expect(lines(FILES.percentileAnchors, anchors, changed)).toEqual([
      " |  |  | block | null",
      "0 |  |  | block | 0",
      "1 |  |  | block | 8",
      "2 |  |  | block | 25",
      "3 |  |  | block | 55",
      "4 |  |  | block | 85",
      "5 |  |  | block | 97",
    ]);
  });

  it("tells an empty last block from no note", () => {
    const rules = partCells(FILES.loadRules, examples);
    expect(lines(FILES.loadRules, new Map(), rules)).toEqual([
      " |  |  | block | null",
    ]);
    const last = undoNotes(
      FILES.loadRules,
      rules,
      diffNotes(FILES.loadRules, new Map(), rules),
    );
    expect(last.size).toBe(0);
  });

  it("keeps a ceiling of null in the last scale", () => {
    const scale = partCells(FILES.scale, examples);
    const changed = edit(scale, [[cellId("ceiling", "", ""), "99"]]);
    expect(lines(FILES.scale, scale, changed)).toContain(
      "ceiling |  |  | block | null",
    );
  });
});

describe("undoNotes", () => {
  /** Every file edited by hand in several ways: undoing gives the last file back. */
  const edited: Record<StoredFile, Cells> = {
    [FILES.exercises]: edit(exercises, [
      [cellId("Bench press", "", "muscle"), "Pecs"],
      [cellId("Plank", "", "muscle"), undefined],
      [cellId("Plank", "", "standard"), undefined],
      [cellId("Plank", "", "measure"), undefined],
      [cellId("Plank", "", "mapping"), undefined],
      [cellId("Dips", "", "muscle"), "Chest"],
      [cellId("Dips", "", "standard"), ""],
      [cellId("Dips", "", "measure"), "reps"],
      [cellId("Dips", "", "mapping"), "none"],
    ]),
    [FILES.exerciseNames]: edit(partCells(FILES.exerciseNames, examples), [
      [cellId("hevy", "Plank", "exercise"), "Push-up"],
      [cellId("liftrank", "Plank", "exercise"), "Plank"],
    ]),
    [FILES.emptyWeights]: edit(partCells(FILES.emptyWeights, examples), [
      [cellId("EZ bar", "", "weight_kg"), undefined],
      [cellId("Trap bar", "", "weight_kg"), "25"],
    ]),
    [FILES.standards]: edit(partCells(FILES.standards, examples), [
      [cellId("bench-press", "80", "level_6"), "170"],
      [cellId("bench-press", "60", "level_5"), undefined],
      [cellId("bench-press", "60", "level_1"), "31"],
    ]),
    [FILES.loadRules]: edit(partCells(FILES.loadRules, examples), [
      [cellId("0", "", "comment"), "x"],
    ]),
    [FILES.percentileAnchors]: edit(
      partCells(FILES.percentileAnchors, examples),
      [[cellId("6", "", ""), "99"]],
    ),
    [FILES.scale]: edit(partCells(FILES.scale, examples), [
      [cellId("ceiling", "", ""), "99"],
      [cellId("colors", "Iron 1", ""), undefined],
    ]),
  };

  it.each(STORED_FILES)("gives back the last %s", (file) => {
    const last = partCells(file, examples);
    const notes = diffNotes(file, last, edited[file]);
    expect(notes.length).toBeGreaterThan(0);
    expect(sameCells(undoNotes(file, edited[file], notes), last)).toBe(true);
  });

  it("gives back the current data when there is no note", () => {
    for (const file of STORED_FILES) {
      expect(undoNotes(file, edited[file], [])).toEqual(edited[file]);
    }
  });
});
