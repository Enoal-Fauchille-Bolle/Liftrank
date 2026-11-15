import { describe, expect, test } from "vitest";
import { latestSetDate, rankAt, rankHistory } from "./rank.ts";
import type { Exercise, RankingData, WorkoutSet } from "./types.ts";

// Invented values: the real standards, anchors and scale are supplied by each instance.
const exercise = (
  name: string,
  muscle: string,
  standard: string,
  measure: Exercise["measure"],
  mapping: Exercise["mapping"] = "exact",
): [string, Exercise] => [name, { name, muscle, standard, measure, mapping }];

const set = (
  date: string,
  exercise: string,
  overrides: Partial<WorkoutSet> = {},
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

const rows = [
  { bodyweight: 60, thresholds: [20, 40, 60, 80, 100] },
  { bodyweight: 80, thresholds: [20, 40, 60, 80, 100] },
];

const data: RankingData = {
  exercises: new Map([
    exercise("Curl", "Arms", "curl", "1rm"),
    exercise("Row", "Back", "row", "1rm"),
    exercise("Machine", "Back", "", "1rm", "none"),
    exercise("Plank", "Core", "plank", "time"),
    exercise("Twist", "Core", "", "reps", "close"),
    exercise("Run", "Cardio", "", null, "none"),
  ]),
  loadRules: [],
  emptyWeights: new Map(),
  standards: new Map([
    ["curl", rows],
    ["row", rows],
    ["plank", rows],
  ]),
  percentileAnchors: [0, 10, 30, 60, 85, 90],
  scale: {
    basis: "percentile",
    ceiling: null,
    ranks: [
      { name: "Wood", share: 25 },
      { name: "Stone", share: 50 },
      { name: "Gem", share: 25 },
    ],
  },
  bodyweights: [{ date: "2000-01-01", bodyweight: 70 }],
  sets: [
    set("2026-01-01", "Curl", { load: 30, reps: 30 }),
    set("2026-02-10", "Curl", { load: 25, reps: 30 }),
    set("2026-02-11", "Curl", { load: 90, reps: 30, warmup: true }),
    set("2026-02-12", "Curl", { load: 25, reps: 30 }),
    set("2026-02-14", "Row", { reps: 30 }),
    set("2026-02-15", "Row", { load: 40, reps: 30 }),
    set("2026-02-15", "Plank", { duration: 50 }),
    set("2026-02-16", "Twist", { reps: 12 }),
    set("2026-02-16", "Machine", { reps: 10 }),
    set("2026-02-17", "Run", { duration: 600 }),
    set("2026-02-18", "Mystery", { load: 10, reps: 10 }),
    set("2026-03-05", "Curl", { load: 60, reps: 30 }),
  ],
};

describe("rankAt", () => {
  const snapshot = rankAt(data, "2026-03-01");

  test("uses the 28 days ending at the reference date", () => {
    expect(snapshot.windowStart).toBe("2026-02-02");
  });

  test("ranks the best set per exercise, earliest on ties, sorted by muscle then name", () => {
    expect(snapshot.rows.filter((r) => r.kind === "exercise")).toEqual([
      expect.objectContaining({
        exercise: "Curl",
        value: 50,
        bestSetDate: "2026-02-10",
        level: 2.5,
        percentile: 45,
        rank: "Stone",
        points: 40,
      }),
      expect.objectContaining({
        exercise: "Row",
        value: 80,
        bestSetDate: "2026-02-15",
        level: 4,
        percentile: 85,
        rank: "Gem",
        points: 0,
      }),
      expect.objectContaining({
        exercise: "Plank",
        measure: "time",
        value: 50,
        rank: "Stone",
        points: 40,
      }),
    ]);
  });

  test("averages exercises per muscle, then muscles overall", () => {
    expect(
      snapshot.rows
        .filter((r) => r.kind === "muscle")
        .map((r) => [r.muscle, r.exerciseCount, r.level]),
    ).toEqual([
      ["Arms", 1, 2.5],
      ["Back", 1, 4],
      ["Core", 1, 2.5],
    ]);
    expect(snapshot.rows.filter((r) => r.kind === "overall")).toEqual([
      expect.objectContaining({
        level: 3,
        percentile: 175 / 3,
        rank: "Stone",
        points: 66,
      }),
    ]);
  });

  test("keeps unranked exercises with their first reason", () => {
    expect(snapshot.rows.filter((r) => r.kind === "unranked_exercise")).toEqual(
      [
        expect.objectContaining({
          exercise: "Machine",
          value: null,
          bestSetDate: "2026-02-16",
          reason: { code: "load_missing" },
        }),
        expect.objectContaining({
          exercise: "Twist",
          value: 12,
          reason: { code: "mapping_uncertain", mapping: "close" },
        }),
      ],
    );
    expect([...snapshot.excluded.keys()]).toEqual(["Twist", "Machine"]);
  });

  test("reports exercises missing from the catalog", () => {
    expect(snapshot.unknownExercises).toEqual(["Mystery"]);
  });
});

describe("rankAt with dated body weights", () => {
  const heavier = [
    { bodyweight: 60, thresholds: [20, 40, 60, 80, 100] },
    { bodyweight: 80, thresholds: [40, 80, 120, 160, 200] },
  ];
  const dated: RankingData = {
    ...data,
    standards: new Map([["curl", heavier]]),
    bodyweights: [
      { date: "2026-02-05", bodyweight: 60 },
      { date: "2026-03-02", bodyweight: 80 },
    ],
    sets: [set("2026-02-10", "Curl", { load: 25, reps: 30 })],
  };
  const curl = (snapshot: ReturnType<typeof rankAt>) =>
    snapshot.rows.find((r) => "exercise" in r && r.exercise === "Curl");

  test("reads the thresholds at the body weight of the reference date", () => {
    expect(curl(rankAt(dated, "2026-03-01"))).toMatchObject({
      kind: "exercise",
      level: 2.5,
    });
  });

  test("reads them at a later date when asked, for the current ranks", () => {
    expect(
      curl(rankAt(dated, "2026-03-01", { bodyweightDate: "2026-03-02" })),
    ).toMatchObject({ kind: "exercise", level: 1.25 });
  });

  test("ranks nothing before the first body weight, and says why", () => {
    const snapshot = rankAt(
      { ...dated, bodyweights: [{ date: "2026-03-02", bodyweight: 80 }] },
      "2026-03-01",
    );
    expect(snapshot.rows).toEqual([
      {
        kind: "unranked_exercise",
        exercise: "Curl",
        muscle: "Arms",
        measure: "1rm",
        value: 50,
        bestSetDate: "2026-02-10",
        reason: { code: "bodyweight_unknown_on_rank_date" },
      },
    ]);
    expect(snapshot.excluded.get("Curl")).toEqual({
      code: "bodyweight_unknown_on_rank_date",
    });
  });
});

describe("rankHistory", () => {
  test("one snapshot per session date, each blind to later sets", () => {
    const history = rankHistory(data);
    expect(history.map((s) => s.referenceDate)).toEqual([
      "2026-01-01",
      "2026-02-10",
      "2026-02-11",
      "2026-02-12",
      "2026-02-14",
      "2026-02-15",
      "2026-02-16",
      "2026-02-17",
      "2026-02-18",
      "2026-03-05",
    ]);
    expect(history[0]?.rows).toEqual([
      expect.objectContaining({
        kind: "exercise",
        exercise: "Curl",
        value: 60,
      }),
      expect.objectContaining({ kind: "muscle" }),
      expect.objectContaining({ kind: "overall" }),
    ]);
    expect(latestSetDate(data)).toBe("2026-03-05");
  });
});
