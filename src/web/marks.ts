import type { Marks, SetMark } from "../db/marks.ts";
import type { MarkedSet, RankingViews } from "../db/ranking-data.ts";
import type {
  Exercise,
  MuscleRank,
  RankedExercise,
  RankingSnapshot,
} from "../ranking/index.ts";
import {
  isCounted,
  sessionRank,
  type ExerciseSession,
  type LoggedSet,
  type SessionRank,
} from "./history.ts";
import { strings } from "./strings.ts";

// A file without times stores its sessions at midnight, so that hour means "no time".
const UNTIMED = "00:00";

/** A stored set as the pages show it, with its mark when one applies. */
export const loggedSet = (s: MarkedSet): LoggedSet =>
  s.mark === undefined ? s.set : { ...s.set, mark: s.mark };

/** Whether any mark is stored: without one, both rankings are the same. */
export const hasMarks = (views: RankingViews) => views.counted !== views.all;

/**
 * The rank of one session of an exercise from the sets that count. When every set is
 * taken out, what they would be worth with them, so the page can show it as such.
 */
export function markedSessionRank(
  views: RankingViews,
  exercise: Exercise,
  session: ExerciseSession,
): SessionRank | undefined {
  const rank = sessionRank(views.counted, exercise, session);
  if (rank !== undefined || session.sets.some(isCounted)) return rank;
  const would = sessionRank(views.all, exercise, {
    ...session,
    sets: session.sets.map((s) => ({ ...s, mark: undefined })),
  });
  return would?.kind === "ranked"
    ? { kind: "removed", rank: would.rank, points: would.points }
    : would;
}

/** Exercises and muscles ranked with every set but not with the marks applied. */
export interface Retired {
  readonly muscles: readonly MuscleRank[];
  readonly exercises: readonly RankedExercise[];
}

/** What the marks take out of a snapshot, with the ranks they would have. */
export function retired(
  counted: RankingSnapshot,
  all: RankingSnapshot,
): Retired {
  const rankedExercises = new Set(
    counted.rows.flatMap((r) => (r.kind === "exercise" ? [r.exercise] : [])),
  );
  const rankedMuscles = new Set(
    counted.rows.flatMap((r) => (r.kind === "muscle" ? [r.muscle] : [])),
  );
  return {
    muscles: all.rows.flatMap((r) =>
      r.kind === "muscle" && !rankedMuscles.has(r.muscle) ? [r] : [],
    ),
    exercises: all.rows.flatMap((r) =>
      r.kind === "exercise" && !rankedExercises.has(r.exercise) ? [r] : [],
    ),
  };
}

/** Why an exercise is taken out, or put back, beside its name. */
export function exerciseLabel(
  exercise: string,
  muscle: string,
  marks: Marks,
): string {
  const s = strings.marks;
  const own = marks.exercises.get(exercise);
  if (own === false) return s.exerciseOut;
  if (marks.muscles.has(muscle)) {
    return own === true ? s.exerciseBack : s.exerciseByMuscle(muscle);
  }
  return s.exerciseBySets;
}

/** Why a muscle is taken out, beside its name. */
export const muscleLabel = (muscle: string, marks: Marks) =>
  marks.muscles.has(muscle)
    ? strings.marks.muscleOut
    : strings.marks.muscleByExercises;

/** `HH:MM` of a workout start, `undefined` for a workout imported without a time. */
export const workoutTime = (startedAt: string) => {
  const time = startedAt.slice(11);
  return time === UNTIMED ? undefined : time;
};

/**
 * Why a set is taken out or put back. `undefined` when the page already says it next to
 * the whole that decides, such as the heading of a workout taken out.
 */
export function setLabel(
  mark: SetMark | undefined,
  shown: { readonly workout: boolean; readonly exercise: boolean },
): string | undefined {
  if (mark === undefined) return undefined;
  const s = strings.marks;
  const { source } = mark;
  switch (source.by) {
    case "set":
      return mark.counted ? s.setBack : s.setOut;
    case "workout":
      return shown.workout
        ? undefined
        : s.setByWorkout(workoutTime(source.startedAt));
    case "exercise":
      return shown.exercise
        ? undefined
        : mark.counted
          ? s.exerciseBack
          : s.setByExercise;
    case "muscle":
      return shown.exercise ? undefined : s.setByMuscle(source.muscle);
  }
}
