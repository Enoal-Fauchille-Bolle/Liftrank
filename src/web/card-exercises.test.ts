import { describe, expect, it } from "vitest";
import type {
  MuscleRank,
  RankedExercise,
  RankingSnapshot,
} from "../ranking/index.ts";
import { cardExercises, ofMuscle } from "./card-exercises.ts";
import type { OutOfWindowExercise } from "./current-ranks.ts";

const exercise = (name: string, muscle: string): RankedExercise => ({
  kind: "exercise",
  exercise: name,
  muscle,
  measure: "reps",
  value: 10,
  bestSetDate: "2026-03-02",
  rank: "Silver 1",
  points: 40,
  level: 4.4,
  percentile: 30,
});

const muscle = (name: string): MuscleRank => ({
  kind: "muscle",
  muscle: name,
  exerciseCount: 1,
  rank: "Silver 1",
  points: 40,
  level: 4.4,
  percentile: 30,
});

const paused = (
  name: string,
  muscleName: string,
  reason: OutOfWindowExercise["reason"] = null,
): OutOfWindowExercise => ({
  exercise: name,
  muscle: muscleName,
  lastSetDate: "2026-01-10",
  reason,
});

const snapshot: RankingSnapshot = {
  referenceDate: "2026-03-02",
  windowStart: "2026-02-03",
  rows: [
    exercise("Écarté", "Pecs"),
    exercise("Développé", "Pecs"),
    exercise("Fente", "Jambes"),
    muscle("Jambes"),
    muscle("Pecs"),
  ],
  excluded: new Map(),
  unknownExercises: [],
};

describe("cardExercises", () => {
  it("sorts each group in French order", () => {
    const lists = cardExercises(snapshot, { muscles: [], exercises: [] }, [
      paused("Pompe", "Pecs"),
      paused("Dips", "Pecs"),
    ]);
    expect(lists.ranked.map((e) => e.exercise)).toEqual([
      "Développé",
      "Écarté",
      "Fente",
    ]);
    expect(lists.paused.map((e) => e.exercise)).toEqual(["Dips", "Pompe"]);
  });

  it("keeps a marked exercise out of the paused ones", () => {
    const lists = cardExercises(
      snapshot,
      { muscles: [], exercises: [exercise("Pompe", "Pecs")] },
      [paused("Pompe", "Pecs")],
    );
    expect(lists.retired.map((e) => e.exercise)).toEqual(["Pompe"]);
    expect(lists.paused).toEqual([]);
  });

  it("leaves out paused exercises a new set would not rank or with no card", () => {
    const lists = cardExercises(snapshot, { muscles: [], exercises: [] }, [
      paused("Pompe", "Pecs", { code: "no_standard" }),
      paused("Curl", "Biceps"),
    ]);
    expect(lists.paused).toEqual([]);
  });
});

describe("ofMuscle", () => {
  it("keeps the exercises of one muscle", () => {
    const lists = cardExercises(
      snapshot,
      { muscles: [], exercises: [exercise("Squat", "Jambes")] },
      [paused("Dips", "Pecs")],
    );
    const legs = ofMuscle(lists, "Jambes");
    expect(legs.ranked.map((e) => e.exercise)).toEqual(["Fente"]);
    expect(legs.retired.map((e) => e.exercise)).toEqual(["Squat"]);
    expect(legs.paused).toEqual([]);
  });
});
