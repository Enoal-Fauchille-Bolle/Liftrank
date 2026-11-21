import { afterEach, describe, expect, it } from "vitest";
import { readHevyExportFile } from "../hevy/export.ts";
import type { ImportedSet } from "../import/types.ts";
import { rankAt } from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { loadReferenceData, saveReferenceData } from "./reference.ts";
import { saveMarks } from "./marks.ts";
import {
  importSets,
  loadSets,
  loadStoredSets,
  loadWorkoutStarts,
} from "./sets.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function memoryDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  saveReferenceData(database.db, readReferenceFiles(EXAMPLES_DIR));
  return database.db;
}

const example = () => readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`);
const SECOND_SESSION = "2026-03-04T07:30";

const lift = (fields: Partial<ImportedSet> = {}): ImportedSet => ({
  source: "hevy",
  startedAt: "2026-03-02T18:00",
  exercise: "Bench Press (Barbell)",
  setNumber: 0,
  position: 0,
  warmup: false,
  load: 60,
  reps: 8,
  rir: null,
  duration: null,
  ...fields,
});

describe("importSets", () => {
  it("stores the example export and reports the names it cannot map", () => {
    const db = memoryDb();
    expect(importSets(db, example())).toEqual({
      added: 8,
      updated: 0,
      unchanged: 0,
      unmapped: [{ source: "hevy", name: "Lat Pulldown (Cable)" }],
      marked: [],
    });
  });

  it("keeps a set's own mark when an import changes its values, and reports it", () => {
    const db = memoryDb();
    importSets(db, [lift(), lift({ setNumber: 1, load: 70 })]);
    const [first] = loadStoredSets(db);
    if (first === undefined) throw new Error("fixture");
    saveMarks(db, [{ kind: "set", id: first.id, counted: false }]);
    const report = importSets(db, [
      lift({ load: 100, reps: 5 }),
      lift({ setNumber: 1, load: 75 }),
    ]);
    expect(report.marked).toEqual([
      {
        startedAt: "2026-03-02T18:00",
        exercise: "Bench Press (Barbell)",
        counted: false,
        before: { load: 60, reps: 8, duration: null },
        after: { load: 100, reps: 5, duration: null },
      },
    ]);
    expect(loadStoredSets(db).find((s) => s.id === first.id)?.own).toBe(false);
  });

  it("changes nothing when the same export comes again", () => {
    const db = memoryDb();
    importSets(db, example());
    const before = loadSets(db);

    expect(importSets(db, example())).toMatchObject({
      added: 0,
      updated: 0,
      unchanged: 8,
    });
    expect(loadSets(db)).toEqual(before);
  });

  it("adds only the new sets of an overlapping export", () => {
    const db = memoryDb();
    const all = example();
    importSets(
      db,
      all.filter((s) => s.startedAt !== SECOND_SESSION),
    );

    const report = importSets(db, all);
    expect(report).toMatchObject({ added: 3, updated: 0, unchanged: 5 });
    expect(loadSets(db)).toHaveLength(8);
  });

  it("replaces a set whose values changed and counts it", () => {
    const db = memoryDb();
    importSets(db, [lift({ load: 80 })]);

    expect(importSets(db, [lift({ load: 85 })])).toMatchObject({
      added: 0,
      updated: 1,
      unchanged: 0,
    });
    expect(loadSets(db)).toEqual([
      expect.objectContaining({ exercise: "Bench press", load: 85 }),
    ]);
  });

  it("keeps sets of different sources apart", () => {
    const db = memoryDb();
    const report = importSets(db, [lift(), lift({ source: "other" })]);
    expect(report.added).toBe(2);
  });

  it("stores nothing when one set is refused", () => {
    const db = memoryDb();
    expect(() => {
      importSets(db, [lift(), lift({ setNumber: 1, startedAt: "not a date" })]);
    }).toThrow();
    expect(loadSets(db)).toEqual([]);
  });

  it("does not report a name the catalog already has", () => {
    const db = memoryDb();
    expect(importSets(db, [lift({ exercise: "Plank" })]).unmapped).toEqual([]);
  });
});

describe("loadWorkoutStarts", () => {
  it("groups the workout starts of each day, oldest first, once each", () => {
    const db = memoryDb();
    importSets(db, [
      lift({ startedAt: "2026-03-04T18:30" }),
      lift({ startedAt: "2026-03-04T07:30" }),
      lift({ startedAt: "2026-03-04T07:30", setNumber: 1, position: 1 }),
      lift({ source: "liftrank", startedAt: "2026-03-02T00:00" }),
    ]);
    expect([...loadWorkoutStarts(db)]).toEqual([
      ["2026-03-02", ["2026-03-02T00:00"]],
      ["2026-03-04", ["2026-03-04T07:30", "2026-03-04T18:30"]],
    ]);
  });
});

describe("loadSets", () => {
  it("maps names, cuts the date and keeps unmapped names as they are", () => {
    const db = memoryDb();
    importSets(db, example());

    const sets = loadSets(db);
    expect(sets[0]).toEqual({
      date: "2026-03-02",
      exercise: "Bench press",
      load: 40,
      reps: 10,
      rir: null,
      duration: null,
      warmup: true,
    });
    expect(sets.map((s) => s.exercise)).toContain("Lat Pulldown (Cable)");
  });

  it("lists sets by session start, then in file order", () => {
    const db = memoryDb();
    // Stored out of order on purpose.
    importSets(db, [
      lift({ startedAt: "2026-03-04T07:30", reps: 1 }),
      lift({ position: 1, setNumber: 1, reps: 3 }),
      lift({ position: 0, setNumber: 0, reps: 2 }),
    ]);
    expect(loadSets(db).map((s) => s.reps)).toEqual([2, 3, 1]);
  });

  it("follows a changed mapping without a new import", () => {
    const db = memoryDb();
    importSets(db, [lift({ exercise: "Lat Pulldown (Cable)" })]);
    expect(loadSets(db)[0]?.exercise).toBe("Lat Pulldown (Cable)");

    saveReferenceData(db, {
      ...readReferenceFiles(EXAMPLES_DIR),
      exerciseNames: [
        { source: "hevy", name: "Lat Pulldown (Cable)", exercise: "Plank" },
      ],
    });
    expect(loadSets(db)[0]?.exercise).toBe("Plank");
  });

  it("feeds the ranking, which lists the unmapped name as unknown", () => {
    const db = memoryDb();
    importSets(db, example());

    const reference = loadReferenceData(db);
    const snapshot = rankAt(
      {
        ...reference,
        sets: loadSets(db),
      },
      "2026-03-04",
    );
    expect(snapshot.unknownExercises).toEqual(["Lat Pulldown (Cable)"]);
    expect(snapshot.rows.some((r) => r.kind === "overall")).toBe(true);
  });
});
