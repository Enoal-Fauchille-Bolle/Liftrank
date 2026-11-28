import { getTableName, type Table } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { createSession } from "../web/auth/sessions.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { eraseData, isEraseChoice, type EraseChoice } from "./erase.ts";
import { saveReferenceData } from "./reference.ts";
import * as t from "./schema.ts";
import { importSets } from "./sets.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

const WORKOUTS: Table[] = [t.sets, t.rankingMarks];
const BODYWEIGHTS: Table[] = [t.bodyweights, t.profile];
const REFERENCE: Table[] = [
  t.exercises,
  t.exerciseNames,
  t.loadRules,
  t.emptyWeights,
  t.standards,
  t.standardThresholds,
  t.percentileAnchors,
  t.rankScale,
  t.scaleRanks,
  t.rankEmblems,
  t.scaleDivisions,
];
const ACCOUNT: Table[] = [t.user, t.session];

/** Every table holds at least one row. */
function fullDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  const { db } = database;
  saveReferenceData(db, readReferenceFiles(EXAMPLES_DIR));
  importSets(db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  db.insert(t.rankingMarks)
    .values({ kind: "muscle", name: "Chest", counted: false })
    .run();
  db.insert(t.bodyweights).values({ date: "2025-01-01", bodyweight: 70 }).run();
  db.insert(t.profile).values({ id: 1, bodyweight: 70 }).run();
  // The example scale is a percentile one, which has no divisions.
  db.insert(t.scaleDivisions)
    .values({ level: 1, position: 1, name: "Level 1" })
    .run();
  db.insert(t.user)
    .values({
      id: 1,
      username: "me",
      passwordHash: "hash",
      createdAt: "2026-01-01T10:00",
    })
    .run();
  createSession(db);
  return db;
}

const rows = (db: ReturnType<typeof fullDb>, table: Table) =>
  db.select().from(table).all().length;

describe("eraseData", () => {
  it("starts from a database with a row in every table", () => {
    const db = fullDb();
    for (const table of [
      ...WORKOUTS,
      ...BODYWEIGHTS,
      ...REFERENCE,
      ...ACCOUNT,
    ]) {
      expect(rows(db, table), getTableName(table)).toBeGreaterThan(0);
    }
  });

  it.each<[EraseChoice, Table[], Table[]]>([
    ["workouts", WORKOUTS, [...BODYWEIGHTS, ...REFERENCE, ...ACCOUNT]],
    ["bodyweights", [...WORKOUTS, ...BODYWEIGHTS], [...REFERENCE, ...ACCOUNT]],
    ["data", [...WORKOUTS, ...BODYWEIGHTS, ...REFERENCE], ACCOUNT],
    ["everything", [...WORKOUTS, ...BODYWEIGHTS, ...REFERENCE, ...ACCOUNT], []],
  ])("%s empties its tables and keeps the others", (choice, gone, kept) => {
    const db = fullDb();
    eraseData(db, choice);
    for (const table of gone)
      expect(rows(db, table), getTableName(table)).toBe(0);
    for (const table of kept) {
      expect(rows(db, table), getTableName(table)).toBeGreaterThan(0);
    }
  });

  it("knows its choices and nothing else", () => {
    expect(isEraseChoice("data")).toBe(true);
    expect(isEraseChoice("")).toBe(false);
    expect(isEraseChoice("toString")).toBe(false);
  });
});
