import { describe, expect, it } from "vitest";
import type { Exercise, RankingData, WorkoutSet } from "../ranking/index.ts";
import { bestsByDate, findRecords } from "./records.ts";

const exercise = (
  name: string,
  muscle: string,
  measure: Exercise["measure"],
): [string, Exercise] => [
  name,
  { name, muscle, standard: "", measure, mapping: "exact" },
];

const set = (
  date: string,
  name: string,
  overrides: Partial<WorkoutSet> = {},
): WorkoutSet => ({
  date,
  exercise: name,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
  ...overrides,
});

// Invented values: records need no standard, scale or anchors.
const data = (sets: readonly WorkoutSet[]): RankingData => ({
  exercises: new Map([
    exercise("Curl", "Arms", "1rm"),
    exercise("Plank", "Core", "time"),
    exercise("Push-up", "Chest", "reps"),
    exercise("Run", "Cardio", null),
  ]),
  loadRules: [],
  emptyWeights: new Map(),
  standards: new Map(),
  percentileAnchors: [],
  scale: { basis: "percentile", ceiling: null, ranks: [] },
  bodyweight: 70,
  sets,
});

describe("bestsByDate", () => {
  it("keeps the best measured set of each exercise on each date", () => {
    const bests = bestsByDate(
      data([
        set("2026-01-01", "Curl", { load: 20, reps: 10, warmup: true }),
        set("2026-01-01", "Curl", { load: 30, reps: 10 }),
        set("2026-01-01", "Curl", { load: 30, reps: 12 }),
        set("2026-01-01", "Plank", { duration: 60 }),
        // No duration: the ranking cannot measure it.
        set("2026-01-02", "Plank"),
        set("2026-01-02", "Run", { duration: 600 }),
      ]),
    );
    // Epley: 30 kg × 12 is 42 kg; the warm-up and the 40 kg set lose.
    expect(bests).toEqual(
      new Map([
        [
          "2026-01-01",
          new Map([
            ["Curl", 42],
            ["Plank", 60],
          ]),
        ],
      ]),
    );
  });
});

describe("findRecords", () => {
  it("finds the sessions that beat every earlier session, newest first", () => {
    const days = findRecords(
      data([
        set("2026-01-01", "Curl", { load: 30, reps: 10 }),
        set("2026-01-01", "Plank", { duration: 60 }),
        set("2026-01-03", "Curl", { load: 30, reps: 12 }),
        set("2026-01-03", "Plank", { duration: 50 }),
        set("2026-01-05", "Plank", { duration: 75 }),
        set("2026-01-05", "Curl", { load: 30, reps: 11 }),
      ]),
    );
    expect(days.map((d) => d.date)).toEqual(["2026-01-05", "2026-01-03"]);
    // 75 s beats the 60 s of the first session; 50 s on the 3rd did not count.
    expect(days[0]?.records).toEqual([
      {
        exercise: "Plank",
        muscle: "Core",
        measure: "time",
        value: 75,
        previous: 60,
        previousDate: "2026-01-01",
      },
    ]);
    // Epley: 30 kg × 12 is 42 kg, 30 kg × 10 is 40 kg.
    expect(days[1]?.records[0]).toMatchObject({
      exercise: "Curl",
      value: 42,
      previous: 40,
    });
  });

  it("sets no record on the first session of an exercise, nor on a tie", () => {
    const days = findRecords(
      data([
        set("2026-01-01", "Curl", { load: 30, reps: 10 }),
        set("2026-01-02", "Curl", { load: 30, reps: 10 }),
        // 40.000001 kg reads 40 kg: no visible gain, no record.
        set("2026-01-03", "Curl", { load: 30.0000008, reps: 10 }),
      ]),
    );
    expect(days).toEqual([]);
  });

  it("keeps the date of the first session that reached the previous best", () => {
    const days = findRecords(
      data([
        set("2026-01-01", "Push-up", { reps: 20 }),
        set("2026-01-02", "Push-up", { reps: 20 }),
        set("2026-01-04", "Push-up", { reps: 18, rir: 4 }),
      ]),
    );
    expect(days[0]?.records[0]).toMatchObject({
      value: 22,
      previous: 20,
      previousDate: "2026-01-01",
    });
  });

  it("leaves out warm-ups, unmeasured sets, cardio and unknown names", () => {
    const days = findRecords(
      data([
        set("2026-01-01", "Curl", { load: 30, reps: 10 }),
        set("2026-01-02", "Curl", { load: 90, reps: 10, warmup: true }),
        set("2026-01-02", "Curl", { reps: 10 }),
        set("2026-01-01", "Run", { duration: 600 }),
        set("2026-01-02", "Run", { duration: 900 }),
        set("2026-01-01", "Mystery", { load: 10, reps: 10 }),
        set("2026-01-02", "Mystery", { load: 20, reps: 10 }),
      ]),
    );
    expect(days).toEqual([]);
  });
});
