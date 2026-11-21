import { afterEach, describe, expect, it } from "vitest";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import {
  loadMarks,
  markOf,
  NO_MARKS,
  saveMarks,
  type MarkedPlace,
  type Marks,
} from "./marks.ts";
import { loadRankingViews } from "./ranking-data.ts";
import { saveReferenceData } from "./reference.ts";
import { importSets, loadStoredSets } from "./sets.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function exampleDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  saveReferenceData(database.db, readReferenceFiles(EXAMPLES_DIR));
  importSets(
    database.db,
    readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`),
  );
  return database.db;
}

const PUSH = "2026-03-02T18:00";
const place = (fields: Partial<MarkedPlace> = {}): MarkedPlace => ({
  own: null,
  startedAt: PUSH,
  exercise: "Bench press",
  muscle: "Chest",
  ...fields,
});
const marks = (fields: Partial<Marks>): Marks => ({ ...NO_MARKS, ...fields });

describe("markOf", () => {
  it("leaves a set without marks unmarked", () => {
    expect(markOf(place(), NO_MARKS)).toBeUndefined();
  });

  it("takes out the sets of a workout, an exercise or a muscle taken out", () => {
    expect(markOf(place(), marks({ workouts: new Set([PUSH]) }))).toEqual({
      counted: false,
      source: { by: "workout", startedAt: PUSH },
    });
    expect(
      markOf(place(), marks({ exercises: new Map([["Bench press", false]]) })),
    ).toEqual({ counted: false, source: { by: "exercise" } });
    expect(markOf(place(), marks({ muscles: new Set(["Chest"]) }))).toEqual({
      counted: false,
      source: { by: "muscle", muscle: "Chest" },
    });
  });

  it("lets a set put back count under a workout taken out", () => {
    expect(
      markOf(place({ own: true }), marks({ workouts: new Set([PUSH]) })),
    ).toEqual({ counted: true, source: { by: "set" } });
  });

  it("lets an exercise put back count under its muscle taken out", () => {
    expect(
      markOf(
        place(),
        marks({
          muscles: new Set(["Chest"]),
          exercises: new Map([["Bench press", true]]),
        }),
      ),
    ).toEqual({ counted: true, source: { by: "exercise" } });
  });

  it("keeps a set out when its workout is out, even with its exercise put back", () => {
    expect(
      markOf(
        place(),
        marks({
          workouts: new Set([PUSH]),
          muscles: new Set(["Chest"]),
          exercises: new Map([["Bench press", true]]),
        }),
      ),
    ).toEqual({ counted: false, source: { by: "workout", startedAt: PUSH } });
  });

  it("does not report a put-back that overrides nothing", () => {
    expect(markOf(place({ own: true }), NO_MARKS)).toBeUndefined();
    expect(
      markOf(place(), marks({ exercises: new Map([["Bench press", true]]) })),
    ).toBeUndefined();
  });

  it("takes out a set taken out by hand whatever is above it", () => {
    expect(markOf(place({ own: false }), NO_MARKS)).toEqual({
      counted: false,
      source: { by: "set" },
    });
  });
});

describe("saveMarks", () => {
  it("stores and removes the marks of wholes", () => {
    const db = exampleDb();
    saveMarks(db, [
      { kind: "workout", name: PUSH, counted: false },
      { kind: "muscle", name: "Chest", counted: false },
      { kind: "exercise", name: "Bench press", counted: true },
    ]);
    expect(loadMarks(db)).toEqual({
      workouts: new Set([PUSH]),
      exercises: new Map([["Bench press", true]]),
      muscles: new Set(["Chest"]),
    });
    saveMarks(db, [{ kind: "workout", name: PUSH, counted: null }]);
    expect(loadMarks(db).workouts).toEqual(new Set());
  });

  it("refuses a workout or a muscle put back", () => {
    const db = exampleDb();
    expect(() => {
      saveMarks(db, [{ kind: "muscle", name: "Chest", counted: true }]);
    }).toThrow();
  });

  it("clears the put-backs below a whole switched again, not the sets taken out", () => {
    const db = exampleDb();
    const [first, second] = loadStoredSets(db).filter(
      (s) => s.set.exercise === "Bench press" && !s.set.warmup,
    );
    if (first === undefined || second === undefined) throw new Error("fixture");
    saveMarks(db, [
      { kind: "workout", name: PUSH, counted: false },
      { kind: "set", id: first.id, counted: true },
      { kind: "set", id: second.id, counted: false },
    ]);
    saveMarks(db, [{ kind: "workout", name: PUSH, counted: false }]);
    const own = new Map(loadStoredSets(db).map((s) => [s.id, s.own]));
    expect(own.get(first.id)).toBeNull();
    expect(own.get(second.id)).toBe(false);
  });

  it("clears the exercise and set put-backs below a muscle switched again", () => {
    const db = exampleDb();
    const bench = loadStoredSets(db).find(
      (s) => s.set.exercise === "Bench press",
    );
    if (bench === undefined) throw new Error("fixture");
    saveMarks(db, [
      { kind: "muscle", name: "Chest", counted: false },
      { kind: "exercise", name: "Push-up", counted: true },
      { kind: "set", id: bench.id, counted: true },
    ]);
    saveMarks(db, [{ kind: "muscle", name: "Chest", counted: false }]);
    expect(loadMarks(db).exercises).toEqual(new Map());
    expect(loadStoredSets(db).find((s) => s.id === bench.id)?.own).toBeNull();
  });
});

describe("loadRankingViews", () => {
  it("gives the same data twice when no mark takes a set out", () => {
    const views = loadRankingViews(exampleDb());
    expect(views.counted).toBe(views.all);
    expect(views.sets.every((s) => s.mark === undefined)).toBe(true);
  });

  it("leaves the sets taken out out of the counted ranking only", () => {
    const db = exampleDb();
    saveMarks(db, [{ kind: "exercise", name: "Bench press", counted: false }]);
    const views = loadRankingViews(db);
    expect(views.all.sets).toHaveLength(8);
    expect(views.counted.sets).toHaveLength(5);
    expect(views.counted.sets.some((s) => s.exercise === "Bench press")).toBe(
      false,
    );
  });
});
