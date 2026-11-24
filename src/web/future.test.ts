import { describe, expect, it } from "vitest";
import {
  addedLoadToReps,
  type RankingData,
  type WorkoutSet,
} from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { currentRanks } from "./current-ranks.ts";
import { future } from "./future.ts";

const reference = readReferenceFiles(EXAMPLES_DIR);

const set = (
  date: string,
  exercise: string,
  overrides: Partial<WorkoutSet>,
): WorkoutSet => ({
  date,
  exercise,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
  ...overrides,
});

const data = (sets: readonly WorkoutSet[]): RankingData => ({
  ...reference,
  sets,
  bodyweights: [{ date: "2026-01-01", bodyweight: 70 }],
  convertAddedLoad: addedLoadToReps,
});

describe("future", () => {
  const ranked = data([
    set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 2 }),
    set("2026-03-04", "Push-up", { reps: 15, rir: 3 }),
  ]);
  const result = future(ranked);

  it("starts from the current overall rank", () => {
    const overall = currentRanks(ranked).rows.find((r) => r.kind === "overall");
    expect(result?.now).toMatchObject({
      date: "2026-03-04",
      rank: overall?.rank,
      points: overall?.points,
    });
    expect(result?.windowStart).toBe("2026-02-05");
  });

  it("steps when a set leaves the window, 28 days after it, naming it", () => {
    expect(result?.steps.map((p) => p.date)).toEqual(["2026-03-30"]);
    expect(result?.steps[0]?.split).toEqual([
      expect.objectContaining({ exercise: "Bench press", cause: "left" }),
    ]);
  });

  it("ends when the last session leaves too", () => {
    expect(result?.end).toBe("2026-04-01");
  });

  it("gives nothing without sets", () => {
    expect(future(data([]))).toBeNull();
  });
});
