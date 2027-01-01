// The changes the assistant may propose. What a card says is written here from the change
// itself and from what it would do, never from the AI's words, and it is saved only once
// the user approves that very card.
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  addBodyweight,
  bodyweightOn,
  loadBodyweights,
} from "../db/bodyweights.ts";
import type { Db } from "../db/client.ts";
import { answerCard, type Card, type Proposal } from "../db/conversations.ts";
import { unlinkedNames } from "../db/exercise-names.ts";
import { counts, saveMarks } from "../db/marks.ts";
import { loadRankingViews } from "../db/ranking-data.ts";
import {
  loadReferenceParts,
  referenceReady,
  saveHandEdit,
} from "../db/reference.ts";
import { WINDOW_DAYS, type IsoDate } from "../ranking/index.ts";
import { checkReferenceParts } from "../reference/files.ts";
import { kgText } from "./bodyweight-form.ts";
import { currentRanks } from "./current-ranks.ts";
import {
  newExerciseName,
  readExerciseName,
  withExerciseName,
} from "./exercise-name-form.ts";
import { frenchDate } from "./history.ts";
import { text } from "./language.ts";
import { markChanges } from "./mark-form.ts";
import {
  moves,
  setText,
  undone,
  type CurrentMove,
  type RankMove,
} from "./mark-preview.ts";

const CHANGE = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("marks"),
    change: z.strictObject({
      date: z.string(),
      /** Undefined for sets of the whole day. */
      exercise: z.string().optional(),
      /** The ids of the sets to take out. */
      sets: z.array(z.number()),
    }),
  }),
  z.object({
    kind: z.literal("bodyweight"),
    change: z.strictObject({ date: z.string(), bodyweight: z.number() }),
  }),
  z.object({
    kind: z.literal("exercise_name"),
    change: z.strictObject({
      source: z.string(),
      name: z.string(),
      exercise: z.string(),
    }),
  }),
]);

export type Change = z.infer<typeof CHANGE>;
type ChangeOf<K extends Change["kind"]> = Extract<
  Change,
  { kind: K }
>["change"];

/** A label, and its value on one line or more. */
export type Fact = readonly [label: string, value: string | readonly string[]];

/** What a card says before its answer. */
export interface CardView {
  readonly title: string;
  readonly facts: readonly Fact[];
  /** Current ranks that change: the overall rank, then the most affected. */
  readonly moves: readonly RankMove[];
  /** The others, muscles first, to unfold. */
  readonly more: readonly RankMove[];
  /** Said when no current rank changes. */
  readonly same: string;
  /** How to undo it, or what to check. */
  readonly note: string;
  /** Changes with anything above, so an approval holds only for what was shown. */
  readonly token: string;
}

interface Plan {
  readonly facts: readonly Fact[];
  /** The day of the sets concerned, when there is one. */
  readonly day?: IsoDate;
  readonly write: () => void;
}

/** Undefined once the change is no longer possible, such as sets already taken out. */
function planOf(db: Db, asked: Change): Plan | undefined {
  switch (asked.kind) {
    case "marks":
      return marksPlan(db, asked.change);
    case "bodyweight":
      return bodyweightPlan(db, asked.change);
    case "exercise_name":
      return namePlan(db, asked.change);
  }
}

function marksPlan(
  db: Db,
  { date, exercise, sets }: ChangeOf<"marks">,
): Plan | undefined {
  if (!referenceReady(db)) return undefined;
  const views = loadRankingViews(db);
  const ids = new Set(sets);
  const changes = markChanges(views, {
    workouts: [],
    sets: views.sets
      .filter((s) => ids.has(s.id) && counts(s.mark))
      .map(({ id }) => ({ id, was: true, on: false })),
  });
  const out = new Set(changes.flatMap((c) => (c.kind === "set" ? [c.id] : [])));
  if (out.size === 0) return undefined;
  const byExercise = new Map<string, string[]>();
  for (const { id, set } of views.sets) {
    if (!out.has(id)) continue;
    const lines = byExercise.get(set.exercise) ?? [];
    byExercise.set(set.exercise, [...lines, setText(set)]);
  }
  const f = text().assistant.card.facts;
  return {
    facts: [
      ...(exercise === undefined ? [] : [[f.exercise, exercise] as const]),
      [f.session, frenchDate(date)],
      [
        f.sets,
        exercise === undefined
          ? [...byExercise].map(([name, lines]) => f.setsOf(name, lines))
          : [...byExercise.values()].flat(),
      ],
    ],
    day: date,
    write: () => {
      saveMarks(db, changes);
    },
  };
}

function bodyweightPlan(
  db: Db,
  weight: ChangeOf<"bodyweight">,
): Plan | undefined {
  if (bodyweightOn(db, weight.date) !== undefined) return undefined;
  const last = loadBodyweights(db).at(-1);
  const f = text().assistant.card.facts;
  return {
    facts: [
      [f.date, frenchDate(weight.date)],
      [f.weight, `${kgText(weight.bodyweight)} kg`],
      ...(last === undefined
        ? []
        : [
            [
              f.lastWeight,
              f.weightOn(kgText(last.bodyweight), frenchDate(last.date)),
            ] as const,
          ]),
    ],
    write: () => {
      addBodyweight(db, weight);
    },
  };
}

function namePlan(
  db: Db,
  { source, name, exercise }: ChangeOf<"exercise_name">,
): Plan | undefined {
  const unlinked = unlinkedNames(db).find(
    (n) => n.source === source && n.name === name,
  );
  if (unlinked === undefined) return undefined;
  const parts = loadReferenceParts(db);
  const typed = { ...newExerciseName(source, name), exercise };
  const row = readExerciseName(typed, parts);
  if ("field" in row) return undefined;
  const changes = {
    exerciseNames: withExerciseName(parts.exerciseNames ?? [], typed, row),
  };
  if (checkReferenceParts(changes, parts).refused.size > 0) return undefined;
  const muscle = parts.exercises?.get(exercise)?.muscle;
  const f = text().assistant.card.facts;
  return {
    facts: [
      [f.name, name],
      [f.linkTo, muscle === undefined ? exercise : `${exercise} (${muscle})`],
      [f.setCount, String(unlinked.sets)],
    ],
    write: () => {
      saveHandEdit(db, changes);
    },
  };
}

/** Ranks a card shows before the others are unfolded. */
const SHOWN = 3;

/** The overall rank and the largest moves, apart from the others, which keep their order. */
function mostAffected(
  all: readonly CurrentMove[],
): Pick<CardView, "moves" | "more"> {
  const overall = all.filter((m) => m.overall);
  const largest = all
    .filter((m) => !m.overall)
    // Two ranks gained or lost are both infinite, which cannot be subtracted.
    .sort((a, b) => (a.size === b.size ? 0 : b.size - a.size))
    .slice(0, SHOWN - overall.length);
  const shown = [...overall, ...largest];
  return { moves: shown, more: all.filter((m) => !shown.includes(m)) };
}

/** Undefined once the change is no longer possible. */
export function cardView(db: Db, proposal: Proposal): CardView | undefined {
  const asked = CHANGE.parse(proposal);
  const plan = planOf(db, asked);
  if (plan === undefined) return undefined;
  const ranks = () => {
    const { counted } = loadRankingViews(db);
    return { ...currentRanks(counted), scale: counted.scale };
  };
  const ranked = referenceReady(db) ? ranks() : undefined;
  const after =
    ranked &&
    undone(db, () => {
      plan.write();
      return ranks();
    });
  const c = text().assistant.card;
  const view = {
    title: c.title[asked.kind],
    facts: plan.facts,
    ...mostAffected(ranked && after ? moves(ranked, after, ranked.scale) : []),
    same:
      ranked && plan.day !== undefined && plan.day < ranked.windowStart
        ? text().marks.preview.onlyOld(WINDOW_DAYS)
        : text().marks.preview.currentSame,
    note: c.note[asked.kind],
  };
  const token = createHash("sha256").update(JSON.stringify(view)).digest("hex");
  return { ...view, token };
}

/** What an approved card did, in one line. */
export function doneText(proposal: Proposal): string {
  const asked = CHANGE.parse(proposal);
  const d = text().assistant.card.done;
  switch (asked.kind) {
    case "marks": {
      const { date, exercise, sets } = asked.change;
      return d.marks(sets.length, exercise, frenchDate(date));
    }
    case "bodyweight": {
      const { date, bodyweight } = asked.change;
      return d.bodyweight(frenchDate(date), kgText(bodyweight));
    }
    case "exercise_name":
      return d.exercise_name(asked.change.name, asked.change.exercise);
  }
}

/**
 * Saves the change of a card, once. `token` is that of the card as it was shown: when the
 * data has moved since, nothing is saved and the card must be shown again.
 */
export function approveCard(
  db: Db,
  card: Card,
  token: string,
): "done" | "moved" {
  if (card.state !== "proposed") return "done";
  const view = cardView(db, card);
  const plan = planOf(db, CHANGE.parse(card));
  if (view === undefined || plan === undefined) {
    answerCard(db, card.id, "outdated");
    return "done";
  }
  if (view.token !== token) return "moved";
  db.transaction(() => {
    if (answerCard(db, card.id, "approved")) plan.write();
  });
  return "done";
}
