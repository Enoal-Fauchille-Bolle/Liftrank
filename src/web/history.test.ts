import { describe, expect, it } from "vitest";
import type {
  LevelScale,
  PercentileScale,
  RankingRow,
  RankingSnapshot,
} from "../ranking/index.ts";
import {
  buildHistory,
  buildSessions,
  dateOf,
  dayOf,
  rankLadder,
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
