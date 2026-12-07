// The exercise form of « Données »: what was typed, its checks, and the catalog it gives.
import type { Exercise, MappingStatus, Measure } from "../ranking/index.ts";
import { MAPPINGS, MEASURES } from "../reference/enums.ts";
import type { ReferenceParts } from "../reference/types.ts";
import { text } from "./language.ts";

/** The value of « + Nouveau muscle » in the muscle list. */
export const NEW_MUSCLE = "+";

/** The fields of the exercise form, as typed. */
export interface ExerciseTyped {
  /** The name before this edit; empty for a new exercise. */
  readonly original: string;
  readonly name: string;
  readonly muscle: string;
  readonly newMuscle: string;
  readonly standard: string;
  /** A measure, or empty for cardio. */
  readonly measure: string;
  readonly mapping: string;
}

export type ExerciseField =
  "name" | "muscle" | "standard" | "measure" | "mapping";

export interface ExerciseProblem {
  readonly field: ExerciseField;
  readonly message: string;
}

/** The form of a saved exercise, before any change. */
export function exerciseTyped(exercise: Exercise): ExerciseTyped {
  return {
    original: exercise.name,
    name: exercise.name,
    muscle: exercise.muscle,
    newMuscle: "",
    standard: exercise.standard,
    measure: exercise.measure ?? "",
    mapping: exercise.mapping,
  };
}

/** An empty form for a new exercise. */
export const NEW_EXERCISE: ExerciseTyped = {
  original: "",
  name: "",
  muscle: "",
  newMuscle: "",
  standard: "",
  measure: "1rm",
  mapping: "exact",
};

const isMeasure = (value: string): value is Measure =>
  (MEASURES as readonly string[]).includes(value);
const isMapping = (value: string): value is MappingStatus =>
  (MAPPINGS as readonly string[]).includes(value);

/**
 * The exercise the form gives, or its first problem. A standard must be one of the saved
 * standards or drafts, or the one the exercise already had, which a file may name before
 * its thresholds are loaded.
 */
export function readExercise(
  typed: ExerciseTyped,
  saved: ReferenceParts,
  drafts: ReadonlySet<string> = new Set(),
): Exercise | ExerciseProblem {
  const p = text().import.edit.exercises.problems;
  const name = typed.name.trim();
  if (name === "") return { field: "name", message: p.nameEmpty };
  if (name !== typed.original && saved.exercises?.has(name)) {
    return { field: "name", message: p.nameTaken(name) };
  }
  const muscle = (
    typed.muscle === NEW_MUSCLE ? typed.newMuscle : typed.muscle
  ).trim();
  if (muscle === "") return { field: "muscle", message: p.muscleEmpty };
  const before = saved.exercises?.get(typed.original)?.standard;
  if (
    typed.standard !== "" &&
    typed.standard !== before &&
    !saved.standards?.has(typed.standard) &&
    !drafts.has(typed.standard)
  ) {
    return { field: "standard", message: p.standardUnknown };
  }
  if (typed.measure !== "" && !isMeasure(typed.measure)) {
    return { field: "measure", message: p.measureInvalid };
  }
  if (!isMapping(typed.mapping)) {
    return { field: "mapping", message: p.mappingInvalid };
  }
  return {
    name,
    muscle,
    standard: typed.standard,
    measure: typed.measure === "" ? null : typed.measure,
    mapping: typed.mapping,
  };
}

/**
 * The catalog with `exercise` saved: in place of `original`, keeping its position, or
 * at the end for a new one.
 */
export function withExercise(
  exercises: ReadonlyMap<string, Exercise>,
  original: string,
  exercise: Exercise,
): Map<string, Exercise> {
  if (!exercises.has(original)) {
    return new Map([...exercises, [exercise.name, exercise]]);
  }
  return new Map(
    [...exercises].map(([name, e]): [string, Exercise] =>
      name === original ? [exercise.name, exercise] : [name, e],
    ),
  );
}
