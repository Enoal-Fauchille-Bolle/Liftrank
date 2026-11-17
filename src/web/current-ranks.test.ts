import { describe, expect, it } from "vitest";
import {
  addedLoadToReps,
  rankAt,
  type DatedBodyweight,
  type RankingData,
  type WorkoutSet,
} from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { currentRanks, outOfWindow, weightGap } from "./current-ranks.ts";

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

const SETS = [
  set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 2 }),
  set("2026-03-04", "Push-up", { reps: 15, rir: 3 }),
];

const data = (bodyweights: readonly DatedBodyweight[]): RankingData => ({
  ...reference,
  sets: SETS,
  bodyweights,
  convertAddedLoad: addedLoadToReps,
});

const rows = (snapshot: ReturnType<typeof rankAt>) =>
  snapshot.rows.map((r) => ("rank" in r ? r.rank : r.kind));

describe("currentRanks", () => {
  it("ranks the last session with a weight entered since", () => {
    const later = data([
      { date: "2026-01-01", bodyweight: 70 },
      { date: "2026-10-01", bodyweight: 95 },
    ]);
    const current = currentRanks(later);
    expect(current.referenceDate).toBe("2026-03-04");
    expect(current).toEqual(
      rankAt(later, "2026-03-04", { bodyweightDate: "2026-10-01" }),
    );
    // A heavier lifter needs more for the same rank.
    expect(rows(current)).not.toEqual(rows(rankAt(later, "2026-03-04")));
  });

  it("matches the last session's ranks when no weight came since", () => {
    const before = data([{ date: "2026-01-01", bodyweight: 70 }]);
    expect(currentRanks(before)).toEqual(rankAt(before, "2026-03-04"));
  });

  it("ranks the sessions before the first weight once a weight exists", () => {
    const after = data([{ date: "2026-10-01", bodyweight: 70 }]);
    expect(rows(rankAt(after, "2026-03-04"))).toContain("unranked_exercise");
    expect(currentRanks(after)).toEqual(
      rankAt(after, "2026-03-04", { bodyweightDate: "2026-10-01" }),
    );
  });

  it("works without any weight", () => {
    expect(currentRanks(data([]))).toEqual(rankAt(data([]), "2026-03-04"));
  });
});

describe("weightGap", () => {
  const weights = [
    { date: "2026-01-01", bodyweight: 70 },
    { date: "2026-10-01", bodyweight: 72.5 },
  ];

  it("names both weights when the latest one came after the chart and differs", () => {
    expect(weightGap(weights, "2026-03-04")).toEqual({
      chartDate: "2026-03-04",
      chartWeight: 70,
      latestDate: "2026-10-01",
      latestWeight: 72.5,
    });
  });

  it("says nothing when the latest weight is not after the chart's end", () => {
    expect(weightGap(weights, "2026-10-01")).toBeUndefined();
    expect(weightGap(weights, "2026-10-02")).toBeUndefined();
  });

  it("says nothing when the later weight is the same", () => {
    const same = [
      { date: "2026-01-01", bodyweight: 70 },
      { date: "2026-10-01", bodyweight: 70 },
    ];
    expect(weightGap(same, "2026-03-04")).toBeUndefined();
  });

  it("says nothing without a weight on the chart's last day", () => {
    expect(weightGap(weights, "2025-12-31")).toBeUndefined();
    expect(weightGap([], "2026-03-04")).toBeUndefined();
  });
});

describe("outOfWindow", () => {
  const sets = [
    set("2026-01-05", "Push-up", { reps: 12, rir: 2 }),
    set("2026-01-10", "Push-up", { reps: 14, rir: 2 }),
    set("2026-01-12", "Plank", { duration: 60, warmup: true }),
    set("2026-01-15", "Unknown lift", { load: 50, reps: 5 }),
    set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 2 }),
    set("2026-06-01", "Plank", { duration: 60 }),
  ];
  const all: RankingData = {
    ...data([{ date: "2026-01-01", bodyweight: 70 }]),
    sets,
  };

  it("lists the exercises whose last set is before the window, with that date", () => {
    const snapshot = rankAt(all, "2026-03-02");
    expect(outOfWindow(all, snapshot)).toEqual([
      {
        exercise: "Push-up",
        muscle: "Chest",
        lastSetDate: "2026-01-10",
        reason: null,
      },
    ]);
  });

  it("keeps the ranking's reason when a new set would not rank it either", () => {
    const withoutStandard: RankingData = {
      ...all,
      exercises: new Map(
        [...all.exercises].map(([name, exercise]) => [
          name,
          name === "Push-up" ? { ...exercise, standard: "" } : exercise,
        ]),
      ),
    };
    const unusable: RankingData = {
      ...all,
      sets: [
        set("2026-01-10", "Push-up", { rir: 2 }),
        set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 2 }),
      ],
    };
    const reasonOf = (d: RankingData) =>
      outOfWindow(d, rankAt(d, "2026-03-02"))[0]?.reason;
    expect(reasonOf(withoutStandard)).toEqual({ code: "no_standard" });
    expect(reasonOf(unusable)).toEqual({ code: "reps_missing" });
  });

  it("leaves out ranked exercises, warm-ups, unknown names and later sets", () => {
    const snapshot = rankAt(all, "2026-01-31");
    // Push-up is in this window, the plank was only a warm-up, the bench came later.
    expect(outOfWindow(all, snapshot)).toEqual([]);
  });
});
