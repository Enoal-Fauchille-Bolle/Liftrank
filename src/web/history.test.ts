import { describe, expect, it } from "vitest";
import { rankAt, rankLabel } from "../ranking/index.ts";
import type {
  LevelScale,
  PercentileScale,
  RankingData,
  RankingRow,
  RankingSnapshot,
  WorkoutSet,
} from "../ranking/index.ts";
import {
  buildHistory,
  buildSessions,
  dateOf,
  dayOf,
  doneDates,
  exerciseCurve,
  exerciseSessions,
  lastChange,
  performanceCurve,
  pointsChange,
  rankLadder,
  sessionRank,
  setWorth,
  sparkline,
  splitChange,
  valueAxis,
  type CurvePoint,
} from "./history.ts";

const percentile: PercentileScale = {
  basis: "percentile",
  ceiling: null,
  ranks: [
    { name: "Bronze 1", share: 50 },
    { name: "Bronze 2", share: 30 },
    { name: "Top", share: 20 },
  ],
};
const level: LevelScale = {
  basis: "level",
  levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
  top: "Summit",
};

const position = { level: 1, percentile: 50 };
const overall = (rank: string, points: number): RankingRow => ({
  kind: "overall",
  rank,
  points,
  ...position,
});
const muscle = (name: string, rank: string, points: number): RankingRow => ({
  kind: "muscle",
  muscle: name,
  exerciseCount: 1,
  rank,
  points,
  ...position,
});
const snapshot = (
  referenceDate: string,
  rows: RankingRow[],
): RankingSnapshot => ({
  referenceDate,
  windowStart: referenceDate,
  rows,
  excluded: new Map(),
  unknownExercises: [],
});

describe("rankLadder", () => {
  it("lists the ranks of a percentile scale in order", () => {
    expect(rankLadder(percentile)).toEqual(["Bronze 1", "Bronze 2", "Top"]);
  });

  it("lists the divisions of a level scale, then its top rank", () => {
    expect(rankLadder(level)).toEqual(["I-1", "I-2", "II-1", "Summit"]);
  });
});

describe("dates", () => {
  it("goes from a date to a day number and back", () => {
    expect(dayOf("1970-01-02")).toBe(1);
    expect(dateOf(dayOf("2026-03-04"))).toBe("2026-03-04");
  });
});

describe("buildHistory", () => {
  it("has no history without a snapshot", () => {
    expect(buildHistory([], percentile)).toBeNull();
  });

  it("puts a rank at its position on the ladder plus its points", () => {
    const history = buildHistory(
      [
        snapshot("2026-03-01", [overall("Bronze 1", 0)]),
        snapshot("2026-03-08", [overall("Bronze 2", 50)]),
        snapshot("2026-03-15", [overall("Top", 0)]),
      ],
      percentile,
    );
    expect(history?.overall.map((p) => p.height)).toEqual([0, 1.5, 2]);
    expect(history?.overall.map((p) => p.date)).toEqual([
      "2026-03-01",
      "2026-03-08",
      "2026-03-15",
    ]);
    expect(history?.firstDay).toBe(dayOf("2026-03-01"));
    expect(history?.lastDay).toBe(dayOf("2026-03-15"));
  });

  it("starts a muscle curve at its first ranked date and sorts muscles by name", () => {
    const history = buildHistory(
      [
        snapshot("2026-03-01", [
          overall("Bronze 1", 10),
          muscle("Legs", "Bronze 1", 10),
        ]),
        snapshot("2026-03-08", [
          overall("Bronze 1", 20),
          muscle("Legs", "Bronze 1", 30),
          muscle("Abs", "Bronze 2", 5),
        ]),
      ],
      percentile,
    );
    expect(history?.muscles.map((m) => m.muscle)).toEqual(["Abs", "Legs"]);
    expect(history?.muscles[0]?.curve.map((p) => p.date)).toEqual([
      "2026-03-08",
    ]);
    expect(history?.muscles[1]?.curve).toHaveLength(2);
  });

  it("skips a rank the scale does not know and rows that are not curves", () => {
    const history = buildHistory(
      [
        snapshot("2026-03-01", [
          overall("Unknown", 0),
          muscle("Abs", "Top", 0),
        ]),
      ],
      percentile,
    );
    expect(history?.overall).toEqual([]);
    expect(history?.muscles[0]?.curve[0]?.height).toBe(2);
  });
});

describe("buildSessions", () => {
  const set = (date: string, exercise: string, warmup = false) => ({
    date,
    exercise,
    load: 50,
    reps: 5,
    rir: null,
    duration: null,
    warmup,
  });
  const exercises = new Map([
    [
      "Squat",
      {
        name: "Squat",
        muscle: "Quadriceps",
        standard: "squat",
        measure: "1rm" as const,
        mapping: "exact" as const,
      },
    ],
  ]);

  it("counts working sets per exercise, in recording order, per date", () => {
    const sessions = buildSessions(
      [
        set("2026-03-02", "Squat", true),
        set("2026-03-02", "Squat"),
        set("2026-03-02", "Mystery"),
        set("2026-03-02", "Squat"),
        set("2026-03-04", "Squat"),
      ],
      exercises,
    );
    expect(sessions.get("2026-03-02")).toEqual([
      { exercise: "Squat", muscle: "Quadriceps", sets: 2 },
      { exercise: "Mystery", muscle: "", sets: 1 },
    ]);
    expect(sessions.get("2026-03-04")).toEqual([
      { exercise: "Squat", muscle: "Quadriceps", sets: 1 },
    ]);
  });

  it("leaves out a date with warm-ups only", () => {
    const sessions = buildSessions(
      [set("2026-03-02", "Squat", true)],
      exercises,
    );
    expect(sessions.size).toBe(0);
  });
});

describe("exerciseCurve", () => {
  const ranked = (
    exercise: string,
    rank: string,
    points: number,
  ): RankingRow => ({
    kind: "exercise",
    exercise,
    muscle: "Legs",
    measure: "1rm",
    value: 100,
    bestSetDate: "2026-03-01",
    rank,
    points,
    ...position,
  });

  it("follows one exercise, skipping dates where it was not ranked", () => {
    const ladder = rankLadder(percentile);
    const curve = exerciseCurve(
      [
        snapshot("2026-03-01", [ranked("Squat", "Bronze 1", 40)]),
        snapshot("2026-03-08", [ranked("Curl", "Bronze 2", 10)]),
        snapshot("2026-03-15", [
          ranked("Squat", "Bronze 2", 25),
          ranked("Curl", "Top", 0),
        ]),
      ],
      ladder,
      "Squat",
    );
    expect(curve.map((p) => [p.date, p.rank, p.height])).toEqual([
      ["2026-03-01", "Bronze 1", 0.4],
      ["2026-03-15", "Bronze 2", 1.25],
    ]);
  });

  it("skips a rank the scale does not know", () => {
    expect(
      exerciseCurve(
        [snapshot("2026-03-01", [ranked("Squat", "Unknown", 0)])],
        rankLadder(percentile),
        "Squat",
      ),
    ).toEqual([]);
  });
});

describe("exerciseSessions", () => {
  const set = (
    date: string,
    exercise: string,
    load: number,
    warmup = false,
  ) => ({ date, exercise, load, reps: 5, rir: null, duration: null, warmup });

  it("groups the working sets of one exercise by date, newest first", () => {
    const sessions = exerciseSessions(
      [
        set("2026-03-02", "Squat", 20, true),
        set("2026-03-02", "Squat", 60),
        set("2026-03-02", "Curl", 10),
        set("2026-03-02", "Squat", 65),
        set("2026-03-09", "Squat", 70),
        set("2026-03-16", "Squat", 20, true),
      ],
      "Squat",
    );
    expect(sessions.map((s) => [s.date, s.sets.map((x) => x.load)])).toEqual([
      ["2026-03-09", [70]],
      ["2026-03-02", [60, 65]],
    ]);
  });
});

describe("lastChange", () => {
  const ladder = ["Bronze 1", "Bronze 2", "Bronze 3"];
  const point = (date: string, rank: string, points: number): CurvePoint => ({
    date,
    day: dayOf(date),
    rank,
    points,
    height: ladder.indexOf(rank) + points / 100,
  });
  const curve = [
    point("2026-11-08", "Bronze 1", 40),
    point("2026-11-15", "Bronze 1", 80),
    point("2026-11-17", "Bronze 2", 5),
    point("2026-11-20", "Bronze 2", 12),
  ];

  it("compares the last two sessions the exercise was done, across ranks", () => {
    const done = new Set(["2026-11-08", "2026-11-15", "2026-11-20"]);
    expect(lastChange(curve, done, ladder)).toEqual({
      before: curve[1],
      after: curve[3],
      points: 32,
    });
  });

  it("skips a session the exercise has no rank on", () => {
    const done = new Set(["2026-11-08", "2026-11-15", "2026-11-22"]);
    expect(lastChange(curve, done, ladder)?.after).toEqual(curve[1]);
  });

  it("gives nothing with a single session", () => {
    expect(lastChange(curve, new Set(["2026-11-20"]), ladder)).toBeUndefined();
  });

  it("reads the dates from the sessions", () => {
    const sessions = new Map([
      ["2026-11-15", [{ exercise: "Curl", muscle: "Biceps", sets: 3 }]],
      ["2026-11-17", [{ exercise: "Squat", muscle: "Jambes", sets: 3 }]],
      ["2026-11-20", [{ exercise: "Curl", muscle: "Biceps", sets: 2 }]],
    ]);
    expect([...doneDates(sessions, "Curl")]).toEqual([
      "2026-11-15",
      "2026-11-20",
    ]);
  });
});

describe("sparkline", () => {
  const point = (date: string, height: number): CurvePoint => ({
    date,
    day: dayOf(date),
    rank: "Bronze 1",
    points: 0,
    height,
  });

  it("fits the last 28 days to the lowest and highest point", () => {
    const line = sparkline(
      [point("2026-11-01", 2.5), point("2026-11-27", 3.5)],
      "2026-11-27",
    );
    expect(line.points).toEqual([
      { x: 1 / 27, y: 0 },
      { x: 1, y: 1 },
    ]);
    expect(line.edges).toEqual([0.5]);
  });

  it("opens the window on the level of the point before it", () => {
    const line = sparkline(
      [point("2026-10-20", 1), point("2026-11-20", 2)],
      "2026-11-27",
    );
    expect(line.points).toEqual([
      { x: 0, y: 0 },
      { x: 20 / 27, y: 1 },
    ]);
  });

  it("puts a flat curve in the middle", () => {
    const line = sparkline(
      [point("2026-11-10", 4.2), point("2026-11-20", 4.2)],
      "2026-11-27",
    );
    expect(line.points.map((p) => p.y)).toEqual([0.5, 0.5]);
    expect(line.edges).toEqual([]);
  });

  it("is empty when no point falls in the window", () => {
    expect(sparkline([point("2026-10-01", 1)], "2026-11-27").points).toEqual(
      [],
    );
  });
});

describe("pointsChange", () => {
  const ladder = ["Silver 3", "Gold 1", "Gold 2", "Titan"];

  it("counts the points within one rank", () => {
    expect(
      pointsChange(
        ladder,
        { rank: "Gold 1", points: 10 },
        { rank: "Gold 1", points: 35 },
      ),
    ).toBe(25);
  });

  it("counts 100 points per rank across ranks", () => {
    expect(
      pointsChange(
        ladder,
        { rank: "Silver 3", points: 90 },
        { rank: "Gold 1", points: 10 },
      ),
    ).toBe(20);
  });

  it("counts the top rank with no points", () => {
    expect(
      pointsChange(
        ladder,
        { rank: "Gold 2", points: 95 },
        { rank: "Titan", points: 0 },
      ),
    ).toBe(5);
  });

  it("gives a loss as a negative number", () => {
    expect(
      pointsChange(
        ladder,
        { rank: "Gold 1", points: 10 },
        { rank: "Silver 3", points: 85 },
      ),
    ).toBe(-25);
  });
});

describe("splitChange", () => {
  const ladder = rankLadder(percentile);
  const at = (p: number) => ({
    level: 0,
    percentile: p,
    ...rankLabel(percentile, { level: 0, percentile: p }),
  });
  const mean = (values: number[]) =>
    values.reduce((a, b) => a + b, 0) / values.length;
  /** Exercises as [name, muscle, percentile, best value]; muscle and overall rows follow. */
  const snapshotOf = (
    date: string,
    exercises: [string, string, number, number?][],
  ): RankingSnapshot => {
    const muscles = [...new Set(exercises.map(([, m]) => m))].map((m) => {
      const own = exercises.filter(([, muscle]) => muscle === m);
      return {
        kind: "muscle" as const,
        muscle: m,
        exerciseCount: own.length,
        ...at(mean(own.map(([, , p]) => p))),
      };
    });
    return snapshot(date, [
      ...exercises.map(([exercise, muscle, p, value]): RankingRow => ({
        kind: "exercise",
        exercise,
        muscle,
        measure: "1rm",
        value: value ?? p,
        bestSetDate: date,
        ...at(p),
      })),
      ...muscles,
      { kind: "overall", ...at(mean(muscles.map((m) => m.percentile))) },
    ]);
  };
  const split = (
    a: [string, string, number, number?][],
    b: [string, string, number, number?][],
    muscle?: string,
  ) =>
    splitChange(
      percentile,
      ladder,
      snapshotOf("2026-03-01", a),
      snapshotOf("2026-03-08", b),
      muscle,
    ).map((s) => [s.exercise, s.points, s.cause]);

  it("gives a better best set its own change, shared by the exercises of its muscle", () => {
    // Legs 15 % then 20 %: Bronze 1 · 30 then · 40.
    expect(
      split(
        [
          ["Squat", "Legs", 20],
          ["Press", "Legs", 10],
        ],
        [
          ["Squat", "Legs", 30],
          ["Press", "Legs", 10],
        ],
        "Legs",
      ),
    ).toEqual([["Squat", 10, "better"]]);
  });

  it("lets a weaker newcomer lower the rank and a weaker leaver raise it", () => {
    const one: [string, string, number][] = [["Squat", "Legs", 20]];
    const two: [string, string, number][] = [...one, ["Lunge", "Legs", 10]];
    expect(split(one, two, "Legs")).toEqual([["Lunge", -10, "new"]]);
    expect(split(two, one, "Legs")).toEqual([["Lunge", 10, "left"]]);
  });

  it("counts a muscle new to the overall rank by its gap with the previous overall", () => {
    // Overall 20 % then 30 %: Bronze 1 · 40 then · 60.
    expect(
      split(
        [["Squat", "Legs", 20]],
        [
          ["Squat", "Legs", 20],
          ["Crunch", "Abs", 40],
        ],
      ),
    ).toEqual([["Crunch", 20, "new"]]);
  });

  it("names a change of thresholds alone and a best set that left the window", () => {
    expect(
      split(
        [
          ["Squat", "Legs", 20, 100],
          ["Press", "Legs", 20, 100],
        ],
        [
          ["Squat", "Legs", 30, 100],
          ["Press", "Legs", 10, 90],
        ],
        "Legs",
      ),
    ).toEqual([
      ["Press", -10, "worse"],
      ["Squat", 10, "weight"],
    ]);
  });

  it("rounds to whole points that add up to the change shown", () => {
    // Three gains of 1/3 point: the mean moves from 20 to 21 points.
    const shares = split(
      [
        ["A", "Legs", 10],
        ["B", "Legs", 10],
        ["C", "Legs", 10],
      ],
      [
        ["A", "Legs", 10.5],
        ["B", "Legs", 10.5],
        ["C", "Legs", 10.5],
      ],
      "Legs",
    );
    expect(shares).toEqual([["A", 1, "better"]]);
  });

  it("has nothing to split for a curve missing from one snapshot", () => {
    expect(
      split([["Squat", "Legs", 20]], [["Crunch", "Abs", 40]], "Legs"),
    ).toEqual([]);
  });
});

describe("performanceCurve", () => {
  const set = (
    date: string,
    exercise: string,
    load: number | null,
    reps: number,
  ): WorkoutSet => ({
    date,
    exercise,
    load,
    reps,
    rir: null,
    duration: null,
    warmup: false,
  });
  // Invented values: the curve needs no standard, scale or anchors.
  const data = (sets: readonly WorkoutSet[]): RankingData => ({
    exercises: new Map(
      ["Curl", "Row"].map((name) => [
        name,
        {
          name,
          muscle: "Arms",
          standard: "",
          measure: "1rm",
          mapping: "exact",
        },
      ]),
    ),
    loadRules: [],
    emptyWeights: new Map(),
    standards: new Map(),
    percentileAnchors: [],
    scale: { basis: "percentile", ceiling: null, ranks: [] },
    bodyweights: [{ date: "2000-01-01", bodyweight: 70 }],
    sets,
  });

  it("keeps the best set of each session of one exercise, oldest first", () => {
    const curve = performanceCurve(
      data([
        set("2026-03-09", "Curl", 30, 12),
        set("2026-03-02", "Curl", 30, 10),
        set("2026-03-02", "Curl", 20, 10),
        set("2026-03-02", "Row", 50, 10),
        // No load: the ranking cannot measure it, so the day has no point.
        set("2026-03-16", "Curl", null, 10),
      ]),
      "Curl",
    );
    // Epley: 30 kg × 10 is 40 kg, 30 kg × 12 is 42 kg.
    expect(curve).toEqual([
      { date: "2026-03-02", day: dayOf("2026-03-02"), value: 40 },
      { date: "2026-03-09", day: dayOf("2026-03-09"), value: 42 },
    ]);
  });
});

describe("valueAxis", () => {
  it("fits the values with a margin, in round steps", () => {
    expect(valueAxis([60, 62.5, 70], "1rm")).toEqual({
      low: 55,
      high: 75,
      step: 5,
    });
  });

  it("never goes below zero", () => {
    expect(valueAxis([1, 10], "reps").low).toBe(0);
  });

  it("gives equal values some height", () => {
    const axis = valueAxis([40, 40], "1rm");
    expect(axis.low).toBeLessThan(40);
    expect(axis.high).toBeGreaterThan(40);
  });

  it("steps repetitions and seconds by whole numbers, never 2.5", () => {
    // A rough step of 2.4 rounds to 2.5 kg, but to 5 repetitions or seconds.
    expect(valueAxis([40, 45], "1rm").step).toBe(2.5);
    expect(valueAxis([40, 45], "reps").step).toBe(5);
    expect(valueAxis([40, 45], "time").step).toBe(5);
    // Never below one repetition or one second.
    expect(valueAxis([3, 3.2], "reps").step).toBe(1);
  });
});

// Fixtures of `sessionRank` and `setWorth`.
const set = (
  date: string,
  exercise: string,
  load: number,
  reps: number,
): WorkoutSet => ({
  date,
  exercise,
  load,
  reps,
  rir: null,
  duration: null,
  warmup: false,
});
// Invented values: Epley gives load × (1 + reps / 30), so 30 kg × 10 is 40 kg.
const curl = {
  name: "Curl",
  muscle: "Arms",
  standard: "curl",
  measure: "1rm",
  mapping: "exact",
} as const;
const twist = { ...curl, name: "Twist", standard: "" };
const data = (sets: readonly WorkoutSet[]): RankingData => ({
  exercises: new Map([
    ["Curl", curl],
    ["Twist", twist],
  ]),
  loadRules: [],
  emptyWeights: new Map(),
  standards: new Map([
    [
      "curl",
      [
        { bodyweight: 60, thresholds: [20, 40, 60, 80, 100] },
        { bodyweight: 80, thresholds: [20, 40, 60, 80, 100] },
      ],
    ],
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
  bodyweights: [{ date: "2026-03-01", bodyweight: 70 }],
  sets,
});
const sessionOf = (all: RankingData, date: string, exercise: string) => ({
  date,
  sets: all.sets.filter((s) => s.date === date && s.exercise === exercise),
});

describe("sessionRank", () => {
  it("ranks the session's best set alone, ignoring a stronger earlier session", () => {
    const all = data([
      set("2026-03-02", "Curl", 75, 10),
      set("2026-03-09", "Curl", 15, 10),
      set("2026-03-09", "Curl", 30, 10),
      set("2026-03-09", "Curl", 30, 10),
    ]);
    const alone = data(all.sets.filter((s) => s.date === "2026-03-09"));
    // Same rank as a history holding that session only; the tie keeps the first set.
    const expected = rankAt(alone, "2026-03-09").rows[0];
    expect(expected?.kind).toBe("exercise");
    expect(
      sessionRank(all, curl, sessionOf(all, "2026-03-09", "Curl")),
    ).toEqual({
      kind: "ranked",
      rank: expected?.kind === "exercise" ? expected.rank : "",
      points: expected?.kind === "exercise" ? expected.points : -1,
      best: 1,
    });
    const window = rankAt(all, "2026-03-09").rows[0];
    expect(window?.kind === "exercise" && window.bestSetDate).toBe(
      "2026-03-02",
    );
  });

  it("gives the ranking's reason when the session cannot rank", () => {
    const all = data([
      set("2026-02-20", "Curl", 30, 10),
      set("2026-03-02", "Twist", 30, 10),
    ]);
    expect(
      sessionRank(all, curl, sessionOf(all, "2026-02-20", "Curl")),
    ).toEqual({
      kind: "unranked",
      reason: { code: "bodyweight_unknown_on_rank_date" },
    });
    expect(
      sessionRank(all, twist, sessionOf(all, "2026-03-02", "Twist")),
    ).toEqual({
      kind: "unranked",
      reason: { code: "no_standard" },
    });
  });
});

describe("setWorth", () => {
  const plank = {
    ...curl,
    name: "Plank",
    muscle: "Core",
    measure: "time",
  } as const;
  const hold = (date: string, duration: number): WorkoutSet => ({
    ...set(date, "Plank", 0, 0),
    load: null,
    reps: null,
    duration,
  });

  it("gives a set's estimate and the rank it gives alone, whatever the other sets", () => {
    const own = set("2026-03-09", "Curl", 30, 10);
    const all = data([set("2026-03-02", "Curl", 75, 10), own]);
    const expected = rankAt(data([own]), "2026-03-09").rows[0];
    expect(expected?.kind).toBe("exercise");
    expect(setWorth(all, curl, own)).toEqual({
      estimate: { measure: "1rm", value: 40 },
      rank:
        expected?.kind === "exercise"
          ? { rank: expected.rank, points: expected.points }
          : undefined,
    });
  });

  it("gives the estimate alone when the set cannot rank", () => {
    const all = data([]);
    // No standard, then no body weight known on that date.
    expect(setWorth(all, twist, set("2026-03-02", "Twist", 30, 10))).toEqual({
      estimate: { measure: "1rm", value: 40 },
      rank: undefined,
    });
    expect(setWorth(all, curl, set("2026-02-20", "Curl", 30, 10))).toEqual({
      estimate: { measure: "1rm", value: 40 },
      rank: undefined,
    });
  });

  it("gives a hold its rank alone, its time being no estimate", () => {
    const worth = setWorth(
      { ...data([]), exercises: new Map([["Plank", plank]]) },
      plank,
      hold("2026-03-02", 60),
    );
    expect(worth?.estimate).toBeUndefined();
    expect(worth?.rank).toBeDefined();
  });

  it("gives nothing for an exercise the ranking ignores or a warm-up", () => {
    expect(
      setWorth(
        data([]),
        { ...curl, measure: null },
        set("2026-03-02", "Curl", 30, 10),
      ),
    ).toBeUndefined();
    expect(
      setWorth(data([]), curl, {
        ...set("2026-03-02", "Curl", 30, 10),
        warmup: true,
      }),
    ).toBeUndefined();
  });
});
