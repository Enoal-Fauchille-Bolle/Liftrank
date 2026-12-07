import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, describe, expect, it } from "vitest";
import { rankAt, type WorkoutSet } from "../ranking/index.ts";
import { EXAMPLES_DIR as VALID_DIR } from "../test-support/paths.ts";
import { readReferenceFiles } from "../reference/files.ts";
import type { RankEmblem, ReferenceData } from "../reference/types.ts";
import { FILES, STORED_FILES } from "../reference/enums.ts";
import * as t from "./schema.ts";
import {
  MIGRATIONS_FOLDER,
  openDatabase,
  type OpenDatabase,
} from "./client.ts";
import {
  loadedReferenceFiles,
  loadRankEmblems,
  loadReferenceData,
  loadReferenceParts,
  referenceReady,
  removeReferenceFile,
  saveReferenceData,
  saveReferenceParts,
} from "./reference.ts";

const open: OpenDatabase[] = [];
const folders: string[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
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
        ["Bronze", { color: "#a8693a", dots: null, family: null }],
        ["Gold", { color: null, dots: 8, family: "Gold" }],
      ]),
    };
    saveReferenceData(db, data);
    expect(loadReferenceData(db).emblems).toEqual(data.emblems);
    expect(loadRankEmblems(db)).toEqual(data.emblems);

    saveReferenceData(db, { ...base, emblems: new Map() });
    expect(loadRankEmblems(db).size).toBe(0);
  });

  it("refuses an emblem the files would have refused", () => {
    const db = memoryDb();
    const bad = (emblem: RankEmblem) => ({
      ...readReferenceFiles(VALID_DIR),
      emblems: new Map([["Bronze", emblem]]),
    });
    expect(() => {
      saveReferenceData(db, bad({ color: "brown", dots: null, family: null }));
    }).toThrow(/rank_emblems_color_valid/);
    expect(() => {
      saveReferenceData(db, bad({ color: null, dots: 13, family: null }));
    }).toThrow(/rank_emblems_dots_valid/);
    expect(() => {
      saveReferenceData(db, bad({ color: null, dots: null, family: "" }));
    }).toThrow(/rank_emblems_family_named/);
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
    const a = rankAt({ ...fromFiles, sets }, "2026-05-01");
    const b = rankAt({ ...fromDb, sets }, "2026-05-01");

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

describe("saving some files", () => {
  const required = new Set([
    FILES.exercises,
    FILES.loadRules,
    FILES.emptyWeights,
    FILES.scale,
  ]);

  it("replaces only the parts sent", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);
    const names = data.exerciseNames.slice(0, 1);

    saveReferenceParts(db, { exerciseNames: names });

    expect(loadReferenceData(db)).toEqual({ ...data, exerciseNames: names });
    expect(loadedReferenceFiles(db)).toEqual(new Set(STORED_FILES));
  });

  it("builds, piece by piece, what a full load saves", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);

    saveReferenceParts(db, { exercises: data.exercises });
    expect(loadedReferenceFiles(db)).toEqual(new Set([FILES.exercises]));
    expect(referenceReady(db)).toBe(false);
    saveReferenceParts(db, {
      scale: { scale: data.scale, emblems: data.emblems },
    });
    saveReferenceParts(db, {
      loadRules: data.loadRules,
      emptyWeights: data.emptyWeights,
    });
    expect(loadedReferenceFiles(db)).toEqual(required);
    expect(referenceReady(db)).toBe(true);
    saveReferenceParts(
      db,
      {
        exerciseNames: data.exerciseNames,
        standards: data.standards,
        percentileAnchors: data.percentileAnchors,
      },
      data.bodyweights,
    );

    expect(loadReferenceData(db)).toEqual(data);
    expect(loadedReferenceFiles(db)).toEqual(new Set(STORED_FILES));
  });

  it("gives back each loaded part, and nothing for the others", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    expect(loadReferenceParts(db)).toEqual({});
    saveReferenceParts(db, { exercises: data.exercises });
    expect(loadReferenceParts(db)).toEqual({ exercises: data.exercises });
  });

  it("keeps the saved data when a save fails", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);
    expect(() => {
      saveReferenceParts(db, {
        exerciseNames: [{ source: "hevy", name: "Dips", exercise: "Dip" }],
      });
    }).toThrow();
    expect(loadReferenceData(db)).toEqual(data);
  });

  it("removes the exercise names alone", () => {
    const db = memoryDb();
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceData(db, data);

    removeReferenceFile(db, FILES.exerciseNames);

    expect(loadReferenceData(db)).toEqual({ ...data, exerciseNames: [] });
    expect(loadedReferenceFiles(db)).toEqual(
      new Set([...required, FILES.standards, FILES.percentileAnchors]),
    );
  });

  it.each([FILES.standards, FILES.percentileAnchors] as const)(
    "removes the thresholds and the anchors together, from %s",
    (file) => {
      const db = memoryDb();
      const data = readReferenceFiles(VALID_DIR);
      saveReferenceData(db, data);

      removeReferenceFile(db, file);

      expect(loadReferenceData(db)).toEqual({
        ...data,
        standards: new Map(),
        percentileAnchors: [],
      });
      expect(loadedReferenceFiles(db)).toEqual(
        new Set([...required, FILES.exerciseNames]),
      );
    },
  );
});

describe("notes of hand edits", () => {
  /** A database loaded from the examples, with one note for each file named. */
  const noted = (files: readonly string[]) => {
    const db = memoryDb();
    saveReferenceData(db, readReferenceFiles(VALID_DIR));
    for (const file of files) {
      db.run(
        sql`INSERT INTO reference_notes (file, row_key, field, kind) VALUES (${file}, '', '', ${file.endsWith(".json") || file === FILES.loadRules ? "block" : "added"})`,
      );
    }
    return db;
  };
  const notedFiles = (db: ReturnType<typeof memoryDb>) =>
    db
      .select({ file: t.referenceNotes.file })
      .from(t.referenceNotes)
      .all()
      .map((n) => n.file)
      .sort();
  const all = [...STORED_FILES].sort();

  it("go for the files a load replaces, and stay for the others", () => {
    const db = noted(all);
    const data = readReferenceFiles(VALID_DIR);
    saveReferenceParts(db, {
      exerciseNames: data.exerciseNames,
      scale: { scale: data.scale, emblems: data.emblems },
    });
    expect(notedFiles(db)).toEqual(
      all.filter((f) => f !== FILES.exerciseNames && f !== FILES.scale),
    );
  });

  it("all go when every file is loaded at once", () => {
    const db = noted(all);
    saveReferenceData(db, readReferenceFiles(VALID_DIR));
    expect(notedFiles(db)).toEqual([]);
  });

  it("go with the file removed", () => {
    const db = noted(all);
    removeReferenceFile(db, FILES.exerciseNames);
    expect(notedFiles(db)).toEqual(
      all.filter((f) => f !== FILES.exerciseNames),
    );
  });

  it("of the thresholds and the anchors go together", () => {
    const db = noted(all);
    removeReferenceFile(db, FILES.percentileAnchors);
    expect(notedFiles(db)).toEqual(
      all.filter((f) => f !== FILES.standards && f !== FILES.percentileAnchors),
    );
  });
});

describe("loaded files", () => {
  it("lists none and is not ready before a load", () => {
    const db = memoryDb();
    expect(loadedReferenceFiles(db)).toEqual(new Set());
    expect(referenceReady(db)).toBe(false);
  });

  it("lists every file of a full folder", () => {
    const db = memoryDb();
    saveReferenceData(db, readReferenceFiles(VALID_DIR));
    expect(loadedReferenceFiles(db)).toEqual(new Set(STORED_FILES));
    expect(referenceReady(db)).toBe(true);
  });

  it("leaves out the optional files a folder lacked", () => {
    const db = memoryDb();
    saveReferenceData(db, {
      ...readReferenceFiles(VALID_DIR),
      exerciseNames: [],
      standards: new Map(),
      percentileAnchors: [],
    });
    expect(loadedReferenceFiles(db)).toEqual(
      new Set([
        FILES.exercises,
        FILES.loadRules,
        FILES.emptyWeights,
        FILES.scale,
      ]),
    );
  });

  it("are marked in a database loaded before the list existed", () => {
    // The migrations folder of the version before: the one adding the list and later
    // ones left out.
    const folder = mkdtempSync(join(tmpdir(), "liftrank-"));
    folders.push(folder);
    cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
    const journalPath = join(folder, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
      entries: { tag: string }[];
    };
    journal.entries.splice(
      journal.entries.findIndex((e) => e.tag === "0009_reference-files"),
    );
    writeFileSync(journalPath, JSON.stringify(journal));
    const old = new BetterSqlite3(":memory:");
    let files: unknown[];
    try {
      migrate(drizzle(old), { migrationsFolder: folder });
      old.exec(
        "INSERT INTO rank_scale (id, basis, ceiling) VALUES (1, 'percentile', 99.9); INSERT INTO percentile_anchors (position, percentile) VALUES (0, 0)",
      );
      migrate(drizzle(old), { migrationsFolder: MIGRATIONS_FOLDER });
      files = old
        .prepare("SELECT file FROM reference_files ORDER BY file")
        .all();
    } finally {
      old.close();
    }
    expect(files).toEqual(
      [
        FILES.exercises,
        FILES.loadRules,
        FILES.emptyWeights,
        FILES.scale,
        FILES.standards,
        FILES.percentileAnchors,
      ]
        .sort()
        .map((file) => ({ file })),
    );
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

  it.each([
    [
      "a block note on a keyed file",
      "'exercises.csv', 'Squat', '', 'block', NULL",
      /reference_notes_kind_matches_file/,
    ],
    [
      "a cell note on a block file",
      "'scale.json', 'ranks', 'name', 'changed', 'Iron 1'",
      /reference_notes_kind_matches_file/,
    ],
    [
      "an added row with a field",
      "'exercises.csv', 'Squat', 'muscle', 'added', NULL",
      /reference_notes_added_is_row/,
    ],
    [
      "an added row with an original value",
      "'exercises.csv', 'Squat', '', 'added', 'Legs'",
      /reference_notes_added_is_row/,
    ],
    [
      "a changed cell without its column",
      "'exercises.csv', 'Squat', '', 'changed', 'Legs'",
      /reference_notes_cell_named/,
    ],
    [
      "a deleted cell without its column",
      "'exercises.csv', 'Squat', '', 'deleted', 'Legs'",
      /reference_notes_cell_named/,
    ],
    [
      "an unknown kind",
      "'exercises.csv', 'Squat', 'muscle', 'moved', 'Legs'",
      /reference_notes_kind_valid/,
    ],
    [
      "an unknown file",
      "'profile.json', 'x', 'bodyweight', 'changed', '70'",
      /reference_notes_file_known/,
    ],
  ])("refuses %s", (_, values, error) => {
    const db = memoryDb();
    expect(
      refusal(() => {
        db.run(
          sql.raw(
            `INSERT INTO reference_notes (file, row_key, field, kind, original) VALUES (${values})`,
          ),
        );
      }),
    ).toMatch(error);
  });

  it("refuses two notes for the same cell", () => {
    const db = memoryDb();
    const note = sql`INSERT INTO reference_notes (file, row_key, row_key2, field, kind, original) VALUES ('thresholds.csv', 'bench', '82.5', 'level_1', 'changed', '40')`;
    db.run(note);
    expect(
      refusal(() => {
        db.run(note);
      }),
    ).toMatch(/UNIQUE/);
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
