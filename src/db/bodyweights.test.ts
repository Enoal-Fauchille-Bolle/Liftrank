import { afterEach, describe, expect, it } from "vitest";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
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
});
