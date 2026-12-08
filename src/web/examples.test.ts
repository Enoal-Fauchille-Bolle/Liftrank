import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { loadedReferenceFiles, saveReferenceData } from "../db/reference.ts";
import { importSets, loadStoredSets } from "../db/sets.ts";
import { readWorkoutFile } from "../import/workouts.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { BUNDLED_EXAMPLES, loadExamples } from "./examples.ts";

describe("loadExamples", () => {
  it("points at the repository's examples", () => {
    expect(BUNDLED_EXAMPLES).toBe(
      fileURLToPath(new URL("../../examples", import.meta.url)),
    );
  });

  it("fills an empty database with the reference files and both workout files", () => {
    const database = openDatabase(":memory:");
    const { db } = database;
    try {
      expect(loadExamples(db)).toEqual({
        loaded: true,
        exercises: 11,
        sets: 562,
      });
      expect(loadedReferenceFiles(db).size).toBeGreaterThan(0);
    } finally {
      database.close();
    }
  });

  it("leaves a database holding sets as it is", () => {
    const database = openDatabase(":memory:");
    const { db } = database;
    try {
      importSets(db, readWorkoutFile(`${EXAMPLES_DIR}/liftrank-workouts.csv`));
      const before = loadStoredSets(db).length;
      expect(loadExamples(db)).toEqual({ loaded: false });
      expect(loadStoredSets(db)).toHaveLength(before);
      expect(loadedReferenceFiles(db).size).toBe(0);
    } finally {
      database.close();
    }
  });

  it("leaves a database holding reference files as it is", () => {
    const database = openDatabase(":memory:");
    const { db } = database;
    try {
      saveReferenceData(db, readReferenceFiles(EXAMPLES_DIR));
      expect(loadExamples(db)).toEqual({ loaded: false });
      expect(loadStoredSets(db)).toHaveLength(0);
    } finally {
      database.close();
    }
  });

  it("does nothing a second time", () => {
    const database = openDatabase(":memory:");
    const { db } = database;
    try {
      const first = loadExamples(db);
      expect(loadExamples(db)).toEqual({ loaded: false });
      expect(loadStoredSets(db)).toHaveLength(first.loaded ? first.sets : -1);
    } finally {
      database.close();
    }
  });
});
