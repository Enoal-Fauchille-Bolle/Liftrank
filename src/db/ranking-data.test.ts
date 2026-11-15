import { afterEach, describe, expect, it } from "vitest";
import { readHevyExportFile } from "../hevy/export.ts";
import { addedLoadToReps, latestSetDate, rankAt } from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { loadRankingData } from "./ranking-data.ts";
import { saveReferenceData } from "./reference.ts";
import { importSets } from "./sets.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function emptyDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

describe("loadRankingData", () => {
  it("fails when the reference data is not loaded", () => {
    expect(() => loadRankingData(emptyDb())).toThrow(/not loaded/);
  });

  it("gives the ranking what the files and the import put in the database", () => {
    const db = emptyDb();
    const reference = readReferenceFiles(EXAMPLES_DIR);
    saveReferenceData(db, reference);
    importSets(db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));

    const data = loadRankingData(db);
    expect(data.bodyweights).toEqual([
      { date: "0001-01-01", bodyweight: reference.bodyweight },
    ]);
    expect(data.sets).toHaveLength(8);
    expect(data.convertAddedLoad).toBe(addedLoadToReps);

    // Mapped names reach the ranking as catalog names; the example export also holds
    // one exercise nobody mapped, which the ranking reports instead of guessing.
    const snapshot = rankAt(data, latestSetDate(data));
    expect(snapshot.unknownExercises).toEqual(["Lat Pulldown (Cable)"]);
    expect(snapshot.rows.some((r) => r.kind === "overall")).toBe(true);
  });
});
