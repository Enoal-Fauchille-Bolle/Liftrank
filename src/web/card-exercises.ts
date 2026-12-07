import type { RankedExercise, RankingSnapshot } from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import type { OutOfWindowExercise } from "./current-ranks.ts";
import type { Retired } from "./marks.ts";

/** The exercises a muscle card lists, each group in French order. */
export interface CardExercises {
  /** Counted in the ranking. */
  readonly ranked: readonly RankedExercise[];
  /** Taken out by a mark, with the rank they would have with every set. */
  readonly retired: readonly RankedExercise[];
  /** No set in the window, though a new set would rank them. */
  readonly paused: readonly OutOfWindowExercise[];
}

const byName = (a: { exercise: string }, b: { exercise: string }) =>
  compareFrench(a.exercise, b.exercise);

/**
 * The exercises of every muscle card, as the Ranking page lists them. An exercise the
 * marks take out shows as such, not by what its other sets give.
 */
export function cardExercises(
  snapshot: RankingSnapshot,
  retired: Retired,
  outOfWindow: readonly OutOfWindowExercise[],
): CardExercises {
  const removed = new Set(retired.exercises.map((e) => e.exercise));
  const carded = new Set(
    snapshot.rows.flatMap((r) => (r.kind === "muscle" ? [r.muscle] : [])),
  );
  return {
    ranked: snapshot.rows
      .flatMap((r) => (r.kind === "exercise" ? [r] : []))
      .sort(byName),
    retired: [...retired.exercises].sort(byName),
    paused: outOfWindow
      .filter(
        (e) =>
          !removed.has(e.exercise) && e.reason === null && carded.has(e.muscle),
      )
      .sort(byName),
  };
}

/** The part of the lists that belongs to one muscle's card. */
export const ofMuscle = (
  lists: CardExercises,
  muscle: string,
): CardExercises => ({
  ranked: lists.ranked.filter((e) => e.muscle === muscle),
  retired: lists.retired.filter((e) => e.muscle === muscle),
  paused: lists.paused.filter((e) => e.muscle === muscle),
});
