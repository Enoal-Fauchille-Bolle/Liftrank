// The exercise-name form of « Données »: what was typed, its checks, and the names list
// it gives.
import type { ExerciseName, ReferenceParts } from "../reference/types.ts";
import { text } from "./language.ts";

/** The value of « Autre » in the source list. */
export const NEW_SOURCE = "+";

/** The fields of the exercise-name form, as typed. */
export interface ExerciseNameTyped {
  /** The source and name before this edit; both empty for a new row. */
  readonly originalSource: string;
  readonly originalName: string;
  readonly source: string;
  readonly newSource: string;
  readonly name: string;
  readonly exercise: string;
}

export type ExerciseNameField = "source" | "name" | "exercise";

export interface ExerciseNameProblem {
  readonly field: ExerciseNameField;
  readonly message: string;
}

/** « hevy · Bench Press (Barbell) »: how the screens name a row. */
export const nameLabel = (n: { source: string; name: string }) =>
  `${n.source} · ${n.name}`;

/** The form of a saved row, before any change. */
export function exerciseNameTyped(n: ExerciseName): ExerciseNameTyped {
  return {
    originalSource: n.source,
    originalName: n.name,
    source: n.source,
    newSource: "",
    name: n.name,
    exercise: n.exercise,
  };
}

/** A form for a new row; « Associer » gives the source and name of the sets. */
export const newExerciseName = (source = "", name = ""): ExerciseNameTyped => ({
  originalSource: "",
  originalName: "",
  source,
  newSource: "",
  name,
  exercise: "",
});

const sameRow = (n: ExerciseName, source: string, name: string) =>
  n.source === source && n.name === name;

/**
 * The row the form gives, or its first problem. The exercise must be one of the
 * catalog, picked by hand: nothing is matched by its name.
 */
export function readExerciseName(
  typed: ExerciseNameTyped,
  saved: ReferenceParts,
): ExerciseName | ExerciseNameProblem {
  const p = text().import.edit.names.problems;
  const source = (
    typed.source === NEW_SOURCE ? typed.newSource : typed.source
  ).trim();
  if (source === "") return { field: "source", message: p.sourceEmpty };
  const name = typed.name.trim();
  if (name === "") return { field: "name", message: p.nameEmpty };
  const moved = source !== typed.originalSource || name !== typed.originalName;
  const other = moved
    ? saved.exerciseNames?.find((n) => sameRow(n, source, name))
    : undefined;
  if (other !== undefined) {
    return {
      field: "name",
      message: p.taken(nameLabel(other), other.exercise),
    };
  }
  if (!saved.exercises?.has(typed.exercise)) {
    return { field: "exercise", message: p.exerciseUnknown };
  }
  return { source, name, exercise: typed.exercise };
}

/**
 * The names with `row` saved: in place of the original row, keeping its position, or at
 * the end for a new one.
 */
export function withExerciseName(
  names: readonly ExerciseName[],
  typed: Pick<ExerciseNameTyped, "originalSource" | "originalName">,
  row: ExerciseName,
): ExerciseName[] {
  const at = names.findIndex((n) =>
    sameRow(n, typed.originalSource, typed.originalName),
  );
  if (at < 0) return [...names, row];
  return names.map((n, i) => (i === at ? row : n));
}
