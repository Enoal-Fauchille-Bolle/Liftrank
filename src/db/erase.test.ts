import { getTableName, type Table } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { fillEveryTable } from "../test-support/full-db.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { eraseData, isEraseChoice, type EraseChoice } from "./erase.ts";
import * as t from "./schema.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

const WORKOUTS: Table[] = [
  t.sets,
  t.rankingMarks,
  t.assistantConversations,
  t.assistantMessages,
  t.assistantUsage,
  t.assistantCards,
  t.assistantPlace,
];
const BODYWEIGHTS: Table[] = [t.bodyweights, t.profile];
const REFERENCE: Table[] = [
  t.exercises,
  t.exerciseNames,
  t.loadRules,
  t.emptyWeights,
  t.standards,
  t.standardThresholds,
  t.standardDrafts,
  t.standardDraftThresholds,
  t.pendingLevel,
  t.pendingLevelValues,
  t.pendingLevelRanks,
  t.percentileAnchors,
  t.rankScale,
  t.scaleRanks,
  t.rankEmblems,
  t.scaleDivisions,
  t.referenceFiles,
  t.referenceNotes,
];
const ACCOUNT: Table[] = [
  t.user,
  t.session,
  t.assistantSettings,
  t.assistantModels,
];

/** Every table holds at least one row. */
function fullDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  fillEveryTable(database.db);
  return database.db;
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
