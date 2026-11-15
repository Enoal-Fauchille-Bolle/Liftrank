import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { rankAt, type WorkoutSet } from "../ranking/index.ts";
import { EXAMPLES_DIR as VALID_DIR } from "../test-support/paths.ts";
import { readReferenceFiles } from "../reference/files.ts";
import type { ReferenceData } from "../reference/types.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import {
  loadRankEmblems,
  loadReferenceData,
  saveReferenceData,
} from "./reference.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function memoryDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

const set = (
  date: string,
  exercise: string,
  fields: Partial<WorkoutSet>,
): WorkoutSet => ({
  date,
  exercise,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
  ...fields,
});

describe("reference data in the database", () => {
  it("comes back exactly as it was read from the files", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);
    expect(loadReferenceData(db)).toEqual(data);
  });

  it("keeps a level scale", () => {
    const db = memoryDb();
    const data: ReferenceData = {
      ...readReferenceFiles(VALID_DIR),
      scale: {
        basis: "level",
        levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
        top: "Top",
      },
    };
    saveReferenceData(db, data);
    expect(loadReferenceData(db).scale).toEqual(data.scale);
  });

  it("keeps the emblems and replaces them on a reload", () => {
    const db = memoryDb();
    const base = readReferenceFiles(VALID_DIR);
    const data: ReferenceData = {
      ...base,
      emblems: new Map([
        ["Bronze", { color: "#a8693a", dots: null }],
        ["Gold", { color: null, dots: 8 }],
      ]),
    };
    saveReferenceData(db, data);
    expect(loadReferenceData(db).emblems).toEqual(data.emblems);
    expect(loadRankEmblems(db)).toEqual(data.emblems);

    saveReferenceData(db, { ...base, emblems: new Map() });
    expect(loadRankEmblems(db).size).toBe(0);
  });

  it("refuses a colour or a dot count the files would have refused", () => {
    const db = memoryDb();
    const bad = (emblem: { color: string | null; dots: number | null }) => ({
      ...readReferenceFiles(VALID_DIR),
      emblems: new Map([["Bronze", emblem]]),
    });
    expect(() => {
      saveReferenceData(db, bad({ color: "brown", dots: null }));
    }).toThrow(/rank_emblems_color_valid/);
    expect(() => {
      saveReferenceData(db, bad({ color: null, dots: 13 }));
    }).toThrow(/rank_emblems_dots_valid/);
  });

  it("gives the same ranks as the files it was loaded from", () => {
    const db = memoryDb();
    const fromFiles = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, fromFiles);
    const fromDb = loadReferenceData(db);

    const sets = [
      set("2026-05-01", "Bench press", { load: 80, reps: 5, rir: 0 }),
      // Logged as plates only during January to March: the EZ bar weight is added.
      set("2026-02-10", "Barbell curl", { load: 20, reps: 8, rir: 1 }),
      set("2026-05-01", "Push-up", { reps: 20, rir: 0 }),
      set("2026-05-01", "Plank", { duration: 100 }),
      set("2026-05-01", "Mystery lift", { load: 50, reps: 5 }),
    ];
    const a = rankAt(
      {
        ...fromFiles,
        bodyweights: [{ date: "0001-01-01", bodyweight: fromFiles.bodyweight }],
        sets,
      },
      "2026-05-01",
    );
    const b = rankAt(
      {
        ...fromDb,
        bodyweights: [{ date: "0001-01-01", bodyweight: fromDb.bodyweight }],
        sets,
      },
      "2026-05-01",
    );

    expect(b).toEqual(a);
    expect(b.unknownExercises).toEqual(["Mystery lift"]);
    expect(b.rows.some((r) => r.kind === "overall")).toBe(true);
  });

  it("replaces what was stored instead of merging", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);

    const smaller: ReferenceData = {
      ...data,
      exercises: new Map([...data.exercises].filter(([n]) => n === "Plank")),
      exerciseNames: data.exerciseNames.filter((n) => n.exercise === "Plank"),
      loadRules: [],
      standards: new Map([...data.standards].filter(([k]) => k === "plank")),
    };
    saveReferenceData(db, smaller);

    expect(loadReferenceData(db)).toEqual(smaller);
  });

  it("keeps the previous data when a new load fails", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);

    const broken: ReferenceData = {
      ...data,
      loadRules: [
        {
          exercise: "Not in the catalog",
          from: "2026-01-01",
          until: null,
          entry: { kind: "as_entered" },
        },
      ],
    };
    expect(() => {
      saveReferenceData(db, broken);
    }).toThrow();
    expect(loadReferenceData(db)).toEqual(data);
  });
});

/** Drizzle wraps the SQLite error, whose message is kept in `cause`. */
function refusal(run: () => void): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error && error.cause instanceof Error
      ? error.cause.message
      : String(error);
  }
  throw new Error("expected the database to refuse the statement");
}

describe("database constraints", () => {
  it("refuses a name for an exercise that does not exist", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    expect(
      refusal(() => {
        saveReferenceData(db, {
          ...data,
          exerciseNames: [{ source: "hevy", name: "Squat", exercise: "Squat" }],
        });
      }),
    ).toMatch(/FOREIGN KEY/);
  });

  it("refuses a measure outside the list", () => {
    const db = memoryDb();
    expect(
      refusal(() => {
        db.run(
          sql`INSERT INTO exercises (name, muscle, standard, measure, mapping) VALUES ('x', 'y', '', 'kilos', 'exact')`,
        );
      }),
    ).toMatch(/exercises_measure_valid/);
  });

  it("refuses a second rank scale or profile", () => {
    const db = memoryDb();
    saveReferenceData(db, readReferenceFiles(VALID_DIR));
    expect(
      refusal(() => {
        db.run(
          sql`INSERT INTO rank_scale (id, basis, top) VALUES (2, 'level', 'Top')`,
        );
      }),
    ).toMatch(/rank_scale_single_row/);
    expect(
      refusal(() => {
        db.run(sql`INSERT INTO profile (id, bodyweight) VALUES (2, 70)`);
      }),
    ).toMatch(/profile_single_row/);
  });

  it("refuses an empty-weight rule without equipment", () => {
    const db = memoryDb();
    saveReferenceData(db, readReferenceFiles(VALID_DIR));
    expect(
      refusal(() => {
        db.run(
          sql`INSERT INTO load_rules (exercise, from_date, kind) VALUES ('Plank', '2026-01-01', 'add_empty_weight')`,
        );
      }),
    ).toMatch(/load_rules_equipment_matches_kind/);
  });

  it("refuses a threshold for a standard that does not exist", () => {
    const db = memoryDb();
    expect(
      refusal(() => {
        db.run(
          sql`INSERT INTO standard_thresholds (standard, bodyweight, level, value) VALUES ('nope', 60, 1, 10)`,
        );
      }),
    ).toMatch(/FOREIGN KEY/);
  });
});
