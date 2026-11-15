import { afterEach, describe, expect, it } from "vitest";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
  addBodyweight,
  bodyweightOn,
  dateUndatedBodyweight,
  deleteBodyweight,
  editBodyweight,
  loadBodyweights,
  planBodyweightMerge,
  undatedBodyweight,
} from "./bodyweights.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { saveReferenceData } from "./reference.ts";
import * as t from "./schema.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function emptyDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

const reference = readReferenceFiles(EXAMPLES_DIR);
const weights = (...list: [string, number][]) =>
  list.map(([date, bodyweight]) => ({ date, bodyweight }));

describe("planBodyweightMerge", () => {
  it("adds new dates, reports changed ones and leaves equal ones alone", () => {
    const plan = planBodyweightMerge(
      weights(["2026-01-01", 68], ["2026-02-01", 70]),
      weights(["2026-02-01", 72], ["2026-01-01", 68], ["2025-12-01", 67]),
    );
    expect(plan.added).toEqual(weights(["2025-12-01", 67]));
    expect(plan.replaced).toEqual([
      { date: "2026-02-01", stored: 70, incoming: 72 },
    ]);
    expect(plan.merged).toEqual(
      weights(["2025-12-01", 67], ["2026-01-01", 68], ["2026-02-01", 72]),
    );
  });
});

describe("body weights in the database", () => {
  it("merges the weights of a new reference load by date, keeping the others", () => {
    const db = emptyDb();
    saveReferenceData(db, {
      ...reference,
      bodyweights: weights(["2026-01-01", 68], ["2026-02-01", 70]),
    });
    saveReferenceData(db, {
      ...reference,
      bodyweights: weights(["2026-02-01", 72], ["2026-03-01", 73]),
    });
    expect(loadBodyweights(db)).toEqual(
      weights(["2026-01-01", 68], ["2026-02-01", 72], ["2026-03-01", 73]),
    );
    saveReferenceData(db, { ...reference, bodyweights: [] });
    expect(loadBodyweights(db)).toHaveLength(3);
  });

  it("keeps a weight stored before dates, apart from the dated ones", () => {
    const db = emptyDb();
    expect(undatedBodyweight(db)).toBeUndefined();
    db.insert(t.profile).values({ id: 1, bodyweight: 68 }).run();
    saveReferenceData(db, reference);
    expect(undatedBodyweight(db)).toBe(68);
    expect(loadBodyweights(db)).toEqual(reference.bodyweights);
  });

  it("adds a weight on a free date only, edits and deletes a stored one", () => {
    const db = emptyDb();
    expect(addBodyweight(db, { date: "2026-01-01", bodyweight: 68 })).toBe(
      true,
    );
    expect(addBodyweight(db, { date: "2026-01-01", bodyweight: 70 })).toBe(
      false,
    );
    expect(bodyweightOn(db, "2026-01-01")).toBe(68);
    expect(editBodyweight(db, { date: "2026-01-01", bodyweight: 69.5 })).toBe(
      true,
    );
    expect(editBodyweight(db, { date: "2026-02-01", bodyweight: 70 })).toBe(
      false,
    );
    expect(loadBodyweights(db)).toEqual(weights(["2026-01-01", 69.5]));
    expect(deleteBodyweight(db, "2026-01-01")).toBe(69.5);
    expect(deleteBodyweight(db, "2026-01-01")).toBeUndefined();
    expect(loadBodyweights(db)).toEqual([]);
  });

  it("dates the undated weight once, unless the date already holds one", () => {
    const db = emptyDb();
    expect(dateUndatedBodyweight(db, "2026-01-01")).toEqual({ kind: "none" });
    db.insert(t.profile).values({ id: 1, bodyweight: 68 }).run();
    addBodyweight(db, { date: "2026-02-01", bodyweight: 70 });
    expect(dateUndatedBodyweight(db, "2026-02-01")).toEqual({
      kind: "taken",
      stored: 70,
    });
    expect(undatedBodyweight(db)).toBe(68);
    expect(dateUndatedBodyweight(db, "2026-01-01")).toEqual({
      kind: "dated",
      bodyweight: 68,
    });
    expect(undatedBodyweight(db)).toBeUndefined();
    expect(loadBodyweights(db)).toEqual(
      weights(["2026-01-01", 68], ["2026-02-01", 70]),
    );
  });
});
