import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import { saveMarks } from "../db/marks.ts";
import { loadRankingViews } from "../db/ranking-data.ts";
import { saveReferenceData } from "../db/reference.ts";
import { importSets } from "../db/sets.ts";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
  canSwitch,
  markChanges,
  parseMarkRequest,
  switchableMuscles,
} from "./mark-form.ts";
import { previewMarks } from "./mark-preview.ts";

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

describe("parseMarkRequest", () => {
  it("reads one whole, the workouts and the sets of a form", () => {
    expect(
      parseMarkRequest({
        kind: "exercise",
        name: "Bench press",
        to: "out",
        workout: [PUSH, "2026-03-04T07:30"],
        "workout-on": "2026-03-04T07:30",
        set: ["3:1", "4:0", "bad"],
        "set-on": "4",
      }),
    ).toEqual({
      whole: { kind: "exercise", name: "Bench press", to: "out" },
      workouts: [
        { start: PUSH, on: false },
        { start: "2026-03-04T07:30", on: true },
      ],
      sets: [
        { id: 3, was: true, on: false },
        { id: 4, was: false, on: true },
      ],
    });
  });

  it("ignores a whole of an unknown kind", () => {
    expect(parseMarkRequest({ kind: "set", name: "1", to: "out" })).toEqual({
      workouts: [],
      sets: [],
    });
  });
});

describe("switches", () => {
  it("offers no switch on a warm-up, an exercise without standard or without measure", () => {
    const views = loadRankingViews(exampleDb());
    const switchable = views.sets
      .filter((s) => canSwitch(s.set, views.all))
      .map((s) => s.set.exercise);
    expect(new Set(switchable)).toEqual(
      new Set(["Bench press", "Push-up", "Plank", "Barbell curl"]),
    );
    expect(views.sets.filter((s) => s.set.warmup).length).toBeGreaterThan(0);
    expect(switchableMuscles(views.all).sort()).toEqual([
      "Abs",
      "Biceps",
      "Chest",
    ]);
  });
});

describe("markChanges", () => {
  it("takes out a workout and keeps one of its sets put back in the same edit", () => {
    const db = exampleDb();
    const views = loadRankingViews(db);
    const [kept, other] = views.sets.filter(
      (s) => s.startedAt === PUSH && canSwitch(s.set, views.all),
    );
    if (kept === undefined || other === undefined) throw new Error("fixture");
    const changes = markChanges(
      views,
      parseMarkRequest({
        workout: PUSH,
        // The script turned every set off with the workout, then one was turned on.
        set: [`${String(kept.id)}:0`, `${String(other.id)}:0`],
        "set-on": String(kept.id),
      }),
    );
    expect(changes).toEqual([
      { kind: "workout", name: PUSH, counted: false },
      { kind: "set", id: kept.id, counted: true },
    ]);
  });

  it("takes out a set by hand, and clears that mark when it is turned on again", () => {
    const db = exampleDb();
    const views = loadRankingViews(db);
    const set = views.sets.find((s) => canSwitch(s.set, views.all));
    if (set === undefined) throw new Error("fixture");
    const off = markChanges(
      views,
      parseMarkRequest({ set: `${String(set.id)}:1` }),
    );
    expect(off).toEqual([{ kind: "set", id: set.id, counted: false }]);
    saveMarks(db, off);
    expect(
      markChanges(
        loadRankingViews(db),
        parseMarkRequest({
          set: `${String(set.id)}:0`,
          "set-on": String(set.id),
        }),
      ),
    ).toEqual([{ kind: "set", id: set.id, counted: null }]);
  });

  it("leaves out what would not change and what has no switch", () => {
    const views = loadRankingViews(exampleDb());
    expect(
      markChanges(
        views,
        parseMarkRequest({
          workout: PUSH,
          "workout-on": PUSH,
          kind: "muscle",
          name: "Cardio",
          to: "out",
        }),
      ),
    ).toEqual([]);
  });

  it("puts an exercise back only under its muscle taken out", () => {
    const db = exampleDb();
    saveMarks(db, [{ kind: "muscle", name: "Chest", counted: false }]);
    expect(
      markChanges(
        loadRankingViews(db),
        parseMarkRequest({ kind: "exercise", name: "Bench press", to: "back" }),
      ),
    ).toEqual([{ kind: "exercise", name: "Bench press", counted: true }]);
  });
});

describe("previewMarks", () => {
  it("says which sets stop counting and which ranks change, and saves nothing", () => {
    const db = exampleDb();
    const views = loadRankingViews(db);
    const preview = previewMarks(db, views, [
      { kind: "exercise", name: "Bench press", counted: false },
    ]);
    expect(preview.asked).toEqual([
      "Exercice Bench press : retiré du classement",
    ]);
    expect(preview.out).toEqual([
      { exercise: "Bench press", count: 2, dates: ["02/03/2026"] },
    ]);
    expect(preview.back).toEqual([]);
    expect(preview.current.map((m) => m.name)).toContain("Bench press");
    expect(preview.current.find((m) => m.name === "Bench press")?.after).toBe(
      "Non classé",
    );
    expect(loadRankingViews(db).marks.exercises.size).toBe(0);
  });

  it("counts the put-backs a whole switched again clears", () => {
    const db = exampleDb();
    const views = loadRankingViews(db);
    const set = views.sets.find(
      (s) => s.startedAt === PUSH && canSwitch(s.set, views.all),
    );
    if (set === undefined) throw new Error("fixture");
    saveMarks(db, [
      { kind: "workout", name: PUSH, counted: false },
      { kind: "set", id: set.id, counted: true },
    ]);
    const preview = previewMarks(db, loadRankingViews(db), [
      { kind: "workout", name: PUSH, counted: false },
    ]);
    expect(preview.cleared).toBe(1);
    expect(preview.out.map((g) => g.exercise)).toEqual([set.set.exercise]);
  });
});
