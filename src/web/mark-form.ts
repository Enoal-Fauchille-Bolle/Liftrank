import {
  counts,
  markOf,
  type MarkChange,
  type Marks,
  type WholeKind,
} from "../db/marks.ts";
import type { MarkedSet, RankingViews } from "../db/ranking-data.ts";
import {
  performance,
  type RankingData,
  type WorkoutSet,
} from "../ranking/index.ts";

/**
 * Whether the ranking could rank a set if it counted: a known exercise with a measure
 * and a standard, a working set with what its measure needs. Only those get a switch;
 * the others follow their workout, exercise or muscle.
 */
export function canSwitch(set: WorkoutSet, data: RankingData): boolean {
  const exercise = data.exercises.get(set.exercise);
  return (
    exercise !== undefined &&
    exercise.measure !== null &&
    !set.warmup &&
    data.standards.has(exercise.standard) &&
    "value" in performance(set, exercise, data)
  );
}

/**
 * The switch of a stored set in an edit mode: its row, and whether it counts once its
 * workout counts, which the switch of the workout gives it back. None when the ranking
 * could not rank it.
 */
export function setSwitch(
  s: MarkedSet,
  views: RankingViews,
): { readonly id: number; readonly followOn: boolean } | undefined {
  if (!canSwitch(s.set, views.all)) return undefined;
  // What the set gets back when its workout counts: its own removal, or its wholes.
  const workouts = new Set(views.marks.workouts);
  workouts.delete(s.startedAt);
  const followOn = counts(
    markOf(
      {
        own: s.own === false ? false : null,
        startedAt: s.startedAt,
        exercise: s.set.exercise,
        muscle: views.all.exercises.get(s.set.exercise)?.muscle,
      },
      { ...views.marks, workouts },
    ),
  );
  return { id: s.id, followOn };
}

/** Whether an exercise of the catalog can be ranked at all, so it gets a switch. */
export function canSwitchExercise(name: string, data: RankingData): boolean {
  const exercise = data.exercises.get(name);
  return (
    exercise !== undefined &&
    exercise.measure !== null &&
    data.standards.has(exercise.standard)
  );
}

/** Muscles with at least one exercise that can be ranked, in catalog order. */
export function switchableMuscles(data: RankingData): string[] {
  return [
    ...new Set(
      [...data.exercises.values()]
        .filter((e) => canSwitchExercise(e.name, data))
        .map((e) => e.muscle),
    ),
  ];
}

/** What a marks form asks, as sent by the browser. */
export interface MarkRequest {
  /** One whole to switch, from the exercise page or the settings. */
  readonly whole?: {
    readonly kind: "exercise" | "muscle";
    readonly name: string;
    readonly to: "out" | "back" | "follow";
  };
  /** The day page: each workout listed, and whether its switch is on. */
  readonly workouts: readonly {
    readonly start: string;
    readonly on: boolean;
  }[];
  /** The day page: each set listed, its switch as shown before the edit, and now. */
  readonly sets: readonly {
    readonly id: number;
    readonly was: boolean;
    readonly on: boolean;
  }[];
}

type Body = Record<string, string | File | (string | File)[]>;

const all = (body: Body, name: string): string[] => {
  const value = body[name];
  const list = Array.isArray(value)
    ? value
    : value === undefined
      ? []
      : [value];
  return list.filter((v): v is string => typeof v === "string");
};

const one = (body: Body, name: string) => all(body, name)[0];

/**
 * Reads a marks form. Field names: `kind`, `name` and `to` for one whole; `workout` (each
 * start listed) and `workout-on` (each start switched on); `set` (`<id>:<1|0>`, the id and
 * the switch as shown) and `set-on` (each id switched on).
 */
export function parseMarkRequest(body: Body): MarkRequest {
  const kind = one(body, "kind");
  const name = one(body, "name");
  const to = one(body, "to");
  const whole: MarkRequest["whole"] =
    (kind === "exercise" || kind === "muscle") &&
    name !== undefined &&
    name !== "" &&
    (to === "out" || to === "back" || to === "follow")
      ? { kind, name, to }
      : undefined;
  const workoutsOn = new Set(all(body, "workout-on"));
  const setsOn = new Set(all(body, "set-on"));
  return {
    ...(whole === undefined ? {} : { whole }),
    workouts: [...new Set(all(body, "workout"))].map((start) => ({
      start,
      on: workoutsOn.has(start),
    })),
    sets: all(body, "set").flatMap((field) => {
      const match = /^(\d+):([01])$/.exec(field);
      if (match === null) return [];
      const id = match[1] ?? "";
      return [{ id: Number(id), was: match[2] === "1", on: setsOn.has(id) }];
    }),
  };
}

/** The marks after the changes of wholes, for the sets of the same edit. */
function withWholes(marks: Marks, changes: readonly MarkChange[]): Marks {
  const workouts = new Set(marks.workouts);
  const exercises = new Map(marks.exercises);
  const muscles = new Set(marks.muscles);
  for (const change of changes) {
    if (change.kind === "workout") {
      if (change.counted === null) workouts.delete(change.name);
      else workouts.add(change.name);
    } else if (change.kind === "exercise") {
      if (change.counted === null) exercises.delete(change.name);
      else exercises.set(change.name, change.counted);
    } else if (change.kind === "muscle") {
      if (change.counted === null) muscles.delete(change.name);
      else muscles.add(change.name);
    }
  }
  return { workouts, exercises, muscles };
}

const storedWhole = (marks: Marks, kind: WholeKind, name: string) => {
  switch (kind) {
    case "workout":
      return marks.workouts.has(name) ? false : null;
    case "exercise":
      return marks.exercises.get(name) ?? null;
    case "muscle":
      return marks.muscles.has(name) ? false : null;
  }
};

/**
 * The marks to store for a request, leaving out what the switches cannot reach and what
 * would not change. A set switched by hand keeps its own mark only when it differs from
 * what its wholes give it after the same edit; a set left as shown keeps its mark.
 */
export function markChanges(
  views: RankingViews,
  request: MarkRequest,
): MarkChange[] {
  const { marks } = views;
  const data = views.all;
  const wholes: MarkChange[] = [];
  const { whole } = request;
  if (whole !== undefined) {
    const known =
      whole.kind === "exercise"
        ? canSwitchExercise(whole.name, data)
        : switchableMuscles(data).includes(whole.name);
    // Only an exercise can be put back: a muscle has nothing above it.
    const counted =
      whole.to === "out"
        ? false
        : whole.to === "back" && whole.kind === "exercise"
          ? true
          : null;
    if (known && storedWhole(marks, whole.kind, whole.name) !== counted) {
      wholes.push({ kind: whole.kind, name: whole.name, counted });
    }
  }
  const starts = new Set(views.sets.map((s) => s.startedAt));
  for (const { start, on } of request.workouts) {
    const counted = on ? null : false;
    if (starts.has(start) && storedWhole(marks, "workout", start) !== counted) {
      wholes.push({ kind: "workout", name: start, counted });
    }
  }

  const after = withWholes(marks, wholes);
  const byId = new Map<number, MarkedSet>(views.sets.map((s) => [s.id, s]));
  const sets: MarkChange[] = [];
  for (const { id, was, on } of request.sets) {
    const stored = byId.get(id);
    if (stored === undefined || was === on || !canSwitch(stored.set, data)) {
      continue;
    }
    const inherited = counts(
      markOf(
        {
          own: null,
          startedAt: stored.startedAt,
          exercise: stored.set.exercise,
          muscle: data.exercises.get(stored.set.exercise)?.muscle,
        },
        after,
      ),
    );
    const own = on === inherited ? null : on;
    if (own !== stored.own) sets.push({ kind: "set", id, counted: own });
  }
  return [...wholes, ...sets];
}
