// What the assistant may read: the figures of the pages, written as short English text
// for the AI, the charts it may show and the changes it may propose. Nothing here changes
// anything, and nothing gives the raw standards.
import { z } from "zod";
import type { Reads } from "../assistant/answers.ts";
import type { Tool, ToolCall } from "../assistant/provider.ts";
import type { ChartAsk, Proposal, ReadItem } from "../db/conversations.ts";
import type { UnlinkedName } from "../db/exercise-names.ts";
import { counts } from "../db/marks.ts";
import type { MarkedSet } from "../db/ranking-data.ts";
import {
  WINDOW_DAYS,
  type DatedBodyweight,
  type Exercise,
  type IsoDate,
  type Measure,
  type RankingData,
  type RankLabel,
  type UnrankedReason,
} from "../ranking/index.ts";
import type { Change } from "./assistant-changes.ts";
import {
  BODYWEIGHT_MAX,
  BODYWEIGHT_MIN,
  isIsoDate,
  parseBodyweight,
} from "./bodyweight-form.ts";
import type { ShareCause } from "./chart-data.ts";
import { compareFrench } from "./collate.ts";
import {
  dateOf,
  dayOf,
  type LoggedSet,
  type SessionRank,
  type Share,
} from "./history.ts";
import { text } from "./language.ts";
import { canSwitch } from "./mark-form.ts";
import type { ChartMissing } from "./pages/assistant-chart.tsx";
import type { ExerciseView } from "./pages/exercise.tsx";
import type { HomeRanking } from "./pages/home.tsx";
import type { RecordsView } from "./pages/records.tsx";
import type { SessionDayView } from "./pages/sessions.tsx";
import type { DayRank, SessionDay } from "./sessions.ts";

type Missing = { readonly state: "no-reference" | "no-sets" };

/** Where the figures come from: what the pages show. */
export interface ReadSources {
  readonly ranking: () => HomeRanking;
  /** Undefined for a name the catalog does not hold. */
  readonly exercise: (name: string) => ExerciseView | undefined;
  /** Newest first. */
  readonly sessionDays: () =>
    | {
        readonly state: "ready";
        readonly days: readonly SessionDay[];
        readonly ladder: readonly string[];
      }
    | Missing;
  /** Undefined for a day without a session. */
  readonly sessionDay: (date: IsoDate) => SessionDayView | undefined;
  readonly records: () => RecordsView;
  /** Every logged set, and the catalog. */
  readonly sets: () =>
    | {
        readonly state: "ready";
        readonly sets: readonly MarkedSet[];
        readonly exercises: ReadonlyMap<string, Exercise>;
        /** The ranking with every set, whatever the marks. */
        readonly all: RankingData;
      }
    | Missing;
  /** Oldest first. */
  readonly bodyweights: () => readonly DatedBodyweight[];
  readonly unlinked: () => readonly UnlinkedName[];
  /** What keeps a chart from being drawn, if anything. */
  readonly chartMissing: (ask: ChartAsk) => ChartMissing | undefined;
  /** Whether the app can make a change now. */
  readonly possible: (proposal: Proposal) => boolean;
  readonly today: () => IsoDate;
}

interface Outcome {
  readonly text: string;
  readonly item?: ReadItem;
  readonly chart?: ChartAsk;
  readonly proposal?: Proposal;
}

interface Read {
  readonly tool: Tool;
  readonly run: (input: unknown, sources: ReadSources) => Outcome;
}

/** Why nothing was read, told to the AI so that it corrects its call or says so. */
class Unreadable extends Error {}

const SESSIONS_MAX = 60;
const RECORDS_MAX = 50;
const BODYWEIGHTS_MAX = 60;
const CATALOG_MAX = 80;
const GROUPS_MAX = 80;
/** Sessions of one exercise: the latest without a period, or the most in one. */
const EXERCISE_SESSIONS = 8;
const EXERCISE_SESSIONS_MAX = 40;

const day = (what: string) =>
  z
    .string()
    .refine(isIsoDate, "must be a real date written YYYY-MM-DD")
    .meta({ description: `${what}, YYYY-MM-DD.` });
const FROM = day("First day, included");
const TO = day("Last day, included");
const EXERCISE = z
  .string()
  .meta({ description: "Name of the exercise, written as in the catalog." });

function read<T>({
  name,
  description,
  input,
  run,
}: {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodType<T>;
  readonly run: (input: T, sources: ReadSources) => Outcome;
}): Read {
  const schema = z.toJSONSchema(input, { io: "input" });
  delete schema.$schema;
  return {
    tool: { name, description, input: { ...schema, type: "object" } },
    run: (written, sources) => {
      const checked = input.safeParse(withoutBlanks(written));
      if (!checked.success) {
        const problems = checked.error.issues.map(
          ({ path, message }) => `${path.join(".") || "input"}: ${message}`,
        );
        throw new Unreadable(`Wrong input. ${problems.join("; ")}.`);
      }
      return run(checked.data, sources);
    },
  };
}

/** Some models fill what they leave out with null or an empty text. */
function withoutBlanks(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return input;
  }
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== null && value !== ""),
  );
}

const READS: readonly Read[] = [
  read({
    name: "current_ranks",
    description:
      "The current ranks: overall, each muscle, each exercise with its best performance, and the exercises without a rank with the reason. Also gives the scale of ranks.",
    input: z.object({}),
    run: (_, sources) => ({
      text: ranksText(ready(sources.ranking()), sources.bodyweights()),
      item: { what: "ranks" },
    }),
  }),
  read({
    name: "read_exercise",
    description: `One exercise: its current rank, its best performance ever, and its sessions with every working set. Without a period, its ${String(EXERCISE_SESSIONS)} latest sessions.`,
    input: z.object({
      exercise: EXERCISE,
      from: FROM.optional(),
      to: TO.optional(),
    }),
    run: ({ exercise, ...asked }, sources) => {
      const name = catalogName(exercise, sources);
      const view = exerciseView(name, sources);
      const period = checkPeriod(asked);
      return {
        text: exerciseText(view, period),
        item: { what: "exercise", name, ...period },
      };
    },
  }),
  read({
    name: "rank_needs",
    description:
      "What each rank takes on one exercise at the user's latest body weight, and what is missing to reach the next ones.",
    input: z.object({ exercise: EXERCISE }),
    run: ({ exercise }, sources) => {
      const name = catalogName(exercise, sources);
      const view = exerciseView(name, sources);
      return {
        text: needsText(view, sources.bodyweights().at(-1)),
        item: { what: "needs", name },
      };
    },
  }),
  read({
    name: "list_sessions",
    description:
      "The session days of a period, newest first: workouts, muscles, number of exercises, sets and records, overall rank after the day and its change.",
    input: z.object({ from: FROM, to: TO }),
    run: (asked, sources) => {
      const period = checkPeriod(asked);
      const { days, ladder } = ready(sources.sessionDays());
      const kept = days.filter(({ date }) => inPeriod(date, period));
      return {
        text:
          kept.length === 0
            ? `No session ${periodText(period)}. ${spanText(days)}`
            : [
                `${count(kept.length, "session day")} ${periodText(period)}, newest first:`,
                ...limited(
                  kept.map((d) => dayLine(d, ladder)),
                  SESSIONS_MAX,
                ),
              ].join("\n"),
        item: { what: "sessions", ...period },
      };
    },
  }),
  read({
    name: "read_session",
    description:
      "One session day in full: every working set of every exercise, the records, the ranks after the day, and which exercises moved the overall rank and why.",
    input: z.object({ date: day("The day") }),
    run: ({ date }, sources) => {
      const view = sources.sessionDay(date);
      if (view === undefined) {
        const { days } = ready(sources.sessionDays());
        throw new Unreadable(`No session on ${date}. ${spanText(days)}`);
      }
      return {
        text: sessionText(ready(view)),
        item: { what: "session", from: date },
      };
    },
  }),
  read({
    name: "read_records",
    description:
      "The personal records, newest first: each time a performance beat every earlier session of the same exercise, with the performance before and how the rank moved.",
    input: z.object({
      from: FROM.optional(),
      to: TO.optional(),
      exercise: EXERCISE.optional(),
    }),
    run: ({ exercise, ...asked }, sources) => {
      const period = checkPeriod(asked);
      const name =
        exercise === undefined ? undefined : catalogName(exercise, sources);
      const { days, ladder } = ready(sources.records());
      const lines = days
        .filter(({ date }) => inPeriod(date, period))
        .flatMap(({ records }) => records)
        .filter((r) => name === undefined || r.exercise === name)
        .map((r) => {
          const rank =
            r.after === undefined
              ? "no rank"
              : r.before === undefined
                ? `rank ${rankText(r.after, ladder)}`
                : `rank ${rankText(r.before, ladder)} -> ${rankText(r.after, ladder)}`;
          return `- ${r.date} ${r.exercise} (${r.muscle}): ${valueText(r.value, r.measure)}, before ${valueText(r.previous, r.measure)} on ${r.previousDate}; ${rank}`;
        });
      const of = name === undefined ? "" : ` on ${name}`;
      return {
        text: [
          `${count(lines.length, "record")}${of} ${periodText(period)}. The first session of an exercise sets none.`,
          ...limited(lines, RECORDS_MAX),
        ].join("\n"),
        item: {
          what: "records",
          ...(name === undefined ? {} : { name }),
          ...period,
        },
      };
    },
  }),
  read({
    name: "count_training",
    description:
      "How many session days, working sets and repetitions a period holds, by week, month, muscle or exercise, with the total. Filter on one muscle or one exercise if needed. Use it for every total: never add figures up yourself.",
    input: z.object({
      from: FROM,
      to: TO,
      by: z.enum(["week", "month", "muscle", "exercise"]),
      muscle: z
        .string()
        .optional()
        .meta({ description: "Count only this muscle." }),
      exercise: EXERCISE.optional(),
    }),
    run: ({ by, muscle, exercise, ...asked }, sources) => {
      const period = checkPeriod(asked);
      const { sets, exercises } = ready(sources.sets());
      const only = {
        muscle:
          muscle === undefined ? undefined : muscleNamed(muscle, exercises),
        exercise:
          exercise === undefined ? undefined : catalogName(exercise, sources),
      };
      const name = only.exercise ?? only.muscle;
      return {
        text: countsText({
          sets,
          exercises,
          by,
          only,
          period,
          today: sources.today(),
        }),
        item: {
          what: "counts",
          ...(name === undefined ? {} : { name }),
          ...period,
        },
      };
    },
  }),
  read({
    name: "read_body_weights",
    description:
      "The body weights the user recorded, newest first. Each one counts from its date to the next one.",
    input: z.object({ from: FROM.optional(), to: TO.optional() }),
    run: (asked, sources) => {
      const period = checkPeriod(asked);
      const kept = sources
        .bodyweights()
        .filter(({ date }) => inPeriod(date, period))
        .reverse();
      return {
        text: [
          `${count(kept.length, "body weight")} recorded ${periodText(period)}.`,
          ...limited(
            kept.map((w) => `- ${w.date}: ${round(w.bodyweight)} kg`),
            BODYWEIGHTS_MAX,
          ),
        ].join("\n"),
        item: { what: "bodyweights", ...period },
      };
    },
  }),
  read({
    name: "find_exercises",
    description:
      "The exercises of the catalog with their exact name, muscle, measure and last session. Use it to find the name the other tools need. The names may be in another language than the user's: search by muscle when a word finds nothing.",
    input: z.object({
      search: z
        .string()
        .optional()
        .meta({ description: "Words the name must hold." }),
      muscle: z.string().optional(),
    }),
    run: ({ search, muscle }, sources) => {
      const { sets, exercises } = ready(sources.sets());
      return {
        text: catalogText(sets, exercises, search, muscle),
        item: { what: "catalog" },
      };
    },
  }),
  read({
    name: "unknown_names",
    description:
      "The exercise names of the imported sessions that lead to no exercise of the catalog. Their sets stay out of the ranking until the user links them.",
    input: z.object({}),
    run: (_, sources) => {
      const names = sources.unlinked();
      return {
        text: [
          `${count(names.length, "unknown name")}.`,
          ...limited(
            names.map(
              (n) =>
                `- ${n.name} (from ${n.source}): ${count(n.sets, "set")}, warm-ups included`,
            ),
            CATALOG_MAX,
          ),
        ].join("\n"),
        item: { what: "unknown" },
      };
    },
  }),
  read({
    name: "show_chart",
    description: `Puts one of the app's charts in your answer, after what you wrote so far. It gives you no figure. Kinds:
- rank: the rank over time of one exercise, one muscle, or overall when neither is given.
- compare: the ranks over time of a muscle and its exercises on one chart, or of every muscle and the overall rank without a muscle.
- performance: the best performance of one exercise at each session (estimated one-rep max, repetitions or seconds).
- needs: the performance each rank takes on one exercise, and where the user stands now. It takes no period.`,
    input: z.object({
      kind: z.enum(["rank", "compare", "performance", "needs"]),
      exercise: EXERCISE.optional(),
      muscle: z.string().optional(),
      from: FROM.optional(),
      to: TO.optional(),
    }),
    run: (asked, sources) => {
      const ask = chartAsked(asked, sources);
      const missing = sources.chartMissing(ask);
      if (missing !== undefined) {
        throw new Unreadable(`Not shown: ${CHART_MISSING[missing]}`);
      }
      return {
        text: `Shown in your answer, after what you wrote so far: ${JSON.stringify(ask)}. Go on with your answer, without repeating what comes before.`,
        chart: ask,
      };
    },
  }),
  read({
    name: "propose_body_weight",
    description:
      "Proposes to add one body weight on a day without one. The user approves or refuses it.",
    input: z.object({
      date: day("The day it was measured, not after today"),
      kg: z.number().min(BODYWEIGHT_MIN).max(BODYWEIGHT_MAX).meta({
        description: "To a tenth of a kilogram.",
      }),
    }),
    run: ({ date, kg }, sources) => {
      const bodyweight = parseBodyweight(String(kg));
      if (bodyweight === "weight_invalid") {
        throw new Unreadable("Wrong input. kg: at most one decimal.");
      }
      if (date > sources.today()) {
        throw new Unreadable("Wrong input. date: must not be after today.");
      }
      const taken = sources.bodyweights().find((w) => w.date === date);
      if (taken !== undefined) {
        throw new Unreadable(
          `Not proposed: ${round(taken.bodyweight)} kg is already recorded on ${date}. Only the user can change it, on the Settings page.`,
        );
      }
      return proposed(
        { kind: "bodyweight", change: { date, bodyweight } },
        sources,
      );
    },
  }),
  read({
    name: "propose_sets_out",
    description:
      "Proposes to take sets of one day out of the ranking, for a wrong load or a set that should not count. They stay logged. The user approves or refuses it.",
    input: z.object({
      date: day("The session day"),
      exercise: EXERCISE.optional().meta({
        description: "Left out, every set of the day is taken out.",
      }),
      sets: z.array(z.int().min(1)).min(1).optional().meta({
        description:
          "With an exercise, the numbers of its sets that day, 1 for the first one that read_exercise lists. Left out, all of them.",
      }),
    }),
    run: ({ date, exercise, sets: numbers }, sources) => {
      const { sets, all } = ready(sources.sets());
      const name =
        exercise === undefined ? undefined : catalogName(exercise, sources);
      if (numbers !== undefined && name === undefined) {
        throw new Unreadable("Wrong input. sets: needs an exercise.");
      }
      const listed = sets.filter(
        ({ set }) =>
          set.date === date &&
          !set.warmup &&
          (name === undefined || set.exercise === name),
      );
      const of = name === undefined ? "" : ` of ${name}`;
      if (listed.length === 0) {
        throw new Unreadable(`No working set${of} on ${date}.`);
      }
      const picked =
        numbers === undefined
          ? listed
          : listed.filter((_, i) => numbers.includes(i + 1));
      if (numbers?.some((n) => n > listed.length) === true) {
        throw new Unreadable(
          `Wrong input. sets: there are ${count(listed.length, "working set")}${of} on ${date}.`,
        );
      }
      const counted = picked.filter(
        (s) => counts(s.mark) && canSwitch(s.set, all),
      );
      if (counted.length === 0) {
        throw new Unreadable(
          "Not proposed: these sets already count for nothing in the ranking.",
        );
      }
      return proposed(
        {
          kind: "marks",
          change: {
            date,
            ...(name === undefined ? {} : { exercise: name }),
            sets: counted.map(({ id }) => id),
          },
        },
        sources,
      );
    },
  }),
  read({
    name: "propose_exercise_link",
    description:
      "Proposes to link one of the unknown_names to an exercise of the catalog, so that its sets count. Only for the same movement with the same equipment: when unsure, ask the user. They approve or refuse it.",
    input: z.object({
      name: z.string().meta({ description: "As unknown_names writes it." }),
      source: z.string().optional().meta({
        description: "Needed only when two sources write this name.",
      }),
      exercise: EXERCISE,
    }),
    run: ({ name, source, exercise }, sources) => {
      const found = sources
        .unlinked()
        .filter(
          (n) =>
            n.name === name && (source === undefined || n.source === source),
        );
      const [unlinked] = found;
      if (unlinked === undefined) {
        throw new Unreadable(
          `"${name}" is not an unknown name. Look for it with unknown_names.`,
        );
      }
      if (found.length > 1) {
        throw new Unreadable(
          `Wrong input. source: one of ${found.map((n) => n.source).join(", ")}.`,
        );
      }
      return proposed(
        {
          kind: "exercise_name",
          change: {
            source: unlinked.source,
            name,
            exercise: catalogName(exercise, sources),
          },
        },
        sources,
      );
    },
  }),
];

function proposed(change: Change, sources: ReadSources): Outcome {
  if (!sources.possible(change)) {
    throw new Unreadable("Not proposed: the app cannot make this change.");
  }
  return {
    text: "Shown in your answer as a card to approve, with its effect on the ranks. Nothing is saved yet. Say in a few words what you propose, without repeating the card.",
    proposal: change,
  };
}

const CHART_MISSING: Record<ChartMissing, string> = {
  data: "no session is imported yet, or the reference files of the ranking are not loaded.",
  sessions:
    "a curve takes at least two sessions with a value, and there are fewer. Ask for a longer period or for none. An exercise or a muscle without a rank has no rank curve, but an exercise can have a performance one.",
  standard:
    "what each rank takes on this exercise is not known, because it has no complete strength standard or no body weight is recorded.",
};

/** A chart with the names of the catalog, and an end so that it stays as it was shown. */
function chartAsked(
  {
    kind,
    exercise,
    muscle,
    ...asked
  }: {
    readonly kind: ChartAsk["kind"];
    readonly exercise?: string | undefined;
    readonly muscle?: string | undefined;
    readonly from?: string | undefined;
    readonly to?: string | undefined;
  },
  sources: ReadSources,
): ChartAsk {
  const ofExercise = kind === "performance" || kind === "needs";
  if (ofExercise && exercise === undefined) {
    throw new Unreadable(`Wrong input. exercise: needed for ${kind}.`);
  }
  if (kind === "compare" && exercise !== undefined) {
    throw new Unreadable("Wrong input. compare takes a muscle or nothing.");
  }
  if (kind === "rank" && exercise !== undefined && muscle !== undefined) {
    throw new Unreadable(
      "Wrong input. Give an exercise or a muscle, not both.",
    );
  }
  const period = checkPeriod(asked);
  return {
    kind,
    ...(exercise === undefined
      ? {}
      : { exercise: catalogName(exercise, sources) }),
    ...(muscle === undefined || ofExercise
      ? {}
      : { muscle: muscleNamed(muscle, ready(sources.sets()).exercises) }),
    ...(kind === "needs"
      ? {}
      : { ...period, to: period.to ?? sources.today() }),
  };
}

export function assistantReads(sources: ReadSources): Reads {
  return {
    tools: READS.map(({ tool }) => tool),
    run: (call: ToolCall) => {
      const found = READS.find(({ tool }) => tool.name === call.name);
      if (found === undefined) {
        return { text: `No tool is named ${call.name}.`, failed: true };
      }
      try {
        return found.run(call.input, sources);
      } catch (error) {
        if (!(error instanceof Unreadable)) throw error;
        return { text: error.message, failed: true };
      }
    },
  };
}

// What was asked

type Ready<T> = Extract<T, { readonly state: "ready" }>;

function ready<T extends { readonly state: string }>(view: T): Ready<T> {
  if (view.state === "ready") return view as Ready<T>;
  throw new Unreadable(
    view.state === "no-sets"
      ? "Nothing to read: no session is imported yet. The user does it on the Data page."
      : "Nothing to read: the reference files of the ranking are not loaded yet. The user does it on the Data page.",
  );
}

interface Period {
  readonly from?: IsoDate;
  readonly to?: IsoDate;
}

function checkPeriod({
  from,
  to,
}: {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}): Period {
  if (from !== undefined && to !== undefined && from > to) {
    throw new Unreadable("Wrong input. from: must not be after to.");
  }
  return {
    ...(from === undefined ? {} : { from }),
    ...(to === undefined ? {} : { to }),
  };
}

const inPeriod = (date: IsoDate, { from, to }: Period) =>
  (from === undefined || date >= from) && (to === undefined || date <= to);

const periodText = ({ from, to }: Period) =>
  from !== undefined && to !== undefined
    ? `from ${from} to ${to}`
    : from !== undefined
      ? `since ${from}`
      : to !== undefined
        ? `up to ${to}`
        : "in all";

const spanText = (days: readonly SessionDay[]) =>
  `The sessions go from ${days.at(-1)?.date ?? "-"} to ${days[0]?.date ?? "-"}.`;

/** Without capitals nor accents, to compare what was typed with a name. */
const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** The name as the catalog writes it. Another exercise is never guessed. */
function catalogName(asked: string, sources: ReadSources): string {
  const { exercises } = ready(sources.sets());
  if (exercises.has(asked)) return asked;
  const same = [...exercises.keys()].filter((n) => plain(n) === plain(asked));
  if (same.length === 1 && same[0] !== undefined) return same[0];
  throw new Unreadable(
    `No exercise of the catalog is named "${asked}". Look for its name with find_exercises.`,
  );
}

const musclesOf = (exercises: ReadonlyMap<string, Exercise>) =>
  [...new Set([...exercises.values()].map((e) => e.muscle))].sort(
    compareFrench,
  );

function muscleNamed(
  asked: string,
  exercises: ReadonlyMap<string, Exercise>,
): string {
  const muscles = musclesOf(exercises);
  const found = muscles.find((m) => plain(m) === plain(asked));
  if (found !== undefined) return found;
  throw new Unreadable(
    `No muscle is named "${asked}". The muscles: ${muscles.join(", ")}.`,
  );
}

function exerciseView(name: string, sources: ReadSources): Ready<ExerciseView> {
  const view = sources.exercise(name);
  if (view === undefined) throw new Error(`No page for exercise ${name}`);
  return ready(view);
}

// How it is written

const round = (n: number) => String(Math.round(n * 10) / 10);

const count = (n: number, one: string) =>
  `${String(n)} ${one}${n === 1 ? "" : "s"}`;

const signed = (n: number) => (n > 0 ? `+${String(n)}` : String(n));

/** At most `max` lines, saying how many are left out. */
function limited(lines: readonly string[], max: number): string[] {
  if (lines.length <= max) return [...lines];
  return [
    ...lines.slice(0, max),
    `(${String(lines.length - max)} more not shown: ask for less at once.)`,
  ];
}

const MEASURES: Record<Measure, string> = {
  "1rm": "estimated one-rep max in kg",
  reps: "estimated maximum of repetitions in one set",
  time: "seconds held",
};

/** Once the measure is said. */
const UNITS: Record<Measure, string> = { "1rm": " kg", reps: "", time: " s" };

function valueText(value: number, measure: Measure): string {
  switch (measure) {
    case "1rm":
      return `${round(value)} kg estimated one-rep max`;
    case "reps":
      return `${round(value)} estimated max repetitions`;
    case "time":
      return `${round(value)} s`;
  }
}

/** The last rank has no points. */
const rankText = ({ rank, points }: RankLabel, ladder: readonly string[]) =>
  rank === ladder.at(-1) ? rank : `${rank} ${count(points, "point")}`;

const dayRankText = (rank: DayRank, ladder: readonly string[]) =>
  `${rankText(rank, ladder)}${rank.change === undefined ? "" : ` (${signed(rank.change)})`}`;

/** In the user's language, as on the pages. */
const reasonText = (reason: UnrankedReason, incomplete = false) =>
  text().home.reason(reason, incomplete);

function setText(set: LoggedSet): string {
  const parts: string[] = [];
  const load = set.counted ?? set.load;
  if (load !== null) {
    parts.push(
      `${round(load)} kg${set.counted === undefined || set.load === null ? "" : ` (entered as ${round(set.load)})`}`,
    );
  }
  if (set.reps !== null) {
    parts.push(
      load === null ? count(set.reps, "rep") : `x ${String(set.reps)}`,
    );
  }
  if (set.duration !== null) parts.push(`${round(set.duration)} s`);
  if (set.rir !== null) parts.push(`RIR ${round(set.rir)}`);
  if (set.mark?.counted === false) parts.push("[out of the ranking]");
  return parts.join(" ") || "empty set";
}

const setsText = (sets: readonly LoggedSet[]) => sets.map(setText).join("; ");

function sessionRankText(rank: SessionRank, ladder: readonly string[]): string {
  switch (rank.kind) {
    case "ranked":
      return `worth ${rankText(rank, ladder)}`;
    case "removed":
      return `out of the ranking, would be worth ${rankText(rank, ladder)}`;
    case "unranked":
      return `no rank: ${reasonText(rank.reason)}`;
  }
}

const CAUSES: Record<ShareCause, string> = {
  better: "better performance",
  worse: "lower best performance within the window",
  weight: "same performance, other body weight",
  new: "newly counted",
  left: "no longer within the window",
};

const shareText = (share: Share) =>
  `${signed(share.points)} on the overall rank (${CAUSES[share.cause]})`;

// The reads

function ranksText(
  view: Ready<HomeRanking>,
  bodyweights: readonly DatedBodyweight[],
): string {
  const { snapshot, ladder, retired, outOfWindow, incomplete } = view;
  const { rows } = snapshot;
  const weight = bodyweights.at(-1);
  const overall = rows.find((r) => r.kind === "overall");
  const block = (title: string, lines: readonly string[]) =>
    lines.length === 0 ? [] : [title, ...lines];
  return [
    `Ranks of ${snapshot.referenceDate}, the last session, from the best sets since ${snapshot.windowStart}.`,
    weight === undefined
      ? "No body weight is recorded."
      : `Body weight used: ${round(weight.bodyweight)} kg, recorded on ${weight.date}.`,
    `Scale, lowest to highest: ${ladder.join(", ")}.`,
    `Overall: ${overall === undefined ? "no rank" : rankText(overall, ladder)}`,
    ...block(
      "Muscles:",
      rows.flatMap((r) =>
        r.kind === "muscle"
          ? [
              `- ${r.muscle}: ${rankText(r, ladder)}, from ${count(r.exerciseCount, "exercise")}`,
            ]
          : [],
      ),
    ),
    ...block(
      "Exercises:",
      rows.flatMap((r) =>
        r.kind === "exercise"
          ? [
              `- ${r.exercise} (${r.muscle}): ${rankText(r, ladder)}, ${valueText(r.value, r.measure)} on ${r.bestSetDate}`,
            ]
          : [],
      ),
    ),
    ...block(
      "Exercises done but not ranked:",
      rows.flatMap((r) =>
        r.kind === "unranked_exercise"
          ? [
              `- ${r.exercise} (${r.muscle}): ${reasonText(r.reason, incomplete?.has(r.exercise))}`,
            ]
          : [],
      ),
    ),
    ...block(
      `Exercises without a set in the ${String(WINDOW_DAYS)} days, not counted:`,
      outOfWindow.map(
        (e) => `- ${e.exercise} (${e.muscle}): last done on ${e.lastSetDate}`,
      ),
    ),
    ...block("Taken out of the ranking by the user:", [
      ...retired.muscles.map(
        (m) => `- ${m.muscle}, a muscle: would be ${rankText(m, ladder)}`,
      ),
      ...retired.exercises.map(
        (e) => `- ${e.exercise} (${e.muscle}): would be ${rankText(e, ladder)}`,
      ),
    ]),
    ...(snapshot.unknownExercises.length === 0
      ? []
      : [
          `${count(snapshot.unknownExercises.length, "exercise name")} unknown to the catalog: see unknown_names.`,
        ]),
  ].join("\n");
}

function exerciseText(view: Ready<ExerciseView>, period: Period): string {
  const { exercise, row, ladder, sessions, performance, retired } = view;
  const { name, muscle, measure } = exercise;
  const head = [
    `${name} (${muscle}), ${measure === null ? "tracked but never ranked" : `measured by the ${MEASURES[measure]}`}.`,
  ];
  if (row?.kind === "exercise") {
    head.push(
      `Current rank: ${rankText(row, ladder)}, from ${valueText(row.value, row.measure)} on ${row.bestSetDate}.`,
    );
  } else if (retired !== undefined) {
    head.push(
      `Out of the ranking (${retired.label}): would be ${rankText(retired.would, ladder)}.`,
    );
  } else if (row !== undefined) {
    head.push(
      `No current rank: ${reasonText(row.reason, view.incompleteStandard)}.`,
    );
  } else if (measure !== null) {
    head.push(`No current rank: no counted set within the window.`);
  }
  const best = performance.reduce<(typeof performance)[number] | undefined>(
    (a, b) => (a === undefined || b.value > a.value ? b : a),
    undefined,
  );
  if (best !== undefined && measure !== null) {
    head.push(`Best ever: ${valueText(best.value, measure)} on ${best.date}.`);
  }
  if (sessions.length === 0) return [...head, "Never logged."].join("\n");
  head.push(
    `${count(sessions.length, "session day")} in all, from ${sessions.at(-1)?.date ?? "-"} to ${sessions[0]?.date ?? "-"}.`,
  );

  const bests = new Map(performance.map((p) => [p.date, p.value]));
  const whole = period.from === undefined && period.to === undefined;
  const kept = whole
    ? sessions.slice(0, EXERCISE_SESSIONS)
    : sessions.filter(({ date }) => inPeriod(date, period));
  const title = whole
    ? "Latest sessions, newest first:"
    : `${count(kept.length, "session day")} ${periodText(period)}, newest first:`;
  return [
    ...head,
    title,
    ...limited(
      kept.map(({ date, sets, rank }) => {
        const value = bests.get(date);
        const about = [
          ...(value === undefined || measure === null
            ? []
            : [`best ${round(value)}${UNITS[measure]}`]),
          ...(rank === undefined ? [] : [sessionRankText(rank, ladder)]),
        ];
        return `- ${date}: ${setsText(sets)}${about.length === 0 ? "" : ` | ${about.join(", ")}`}`;
      }),
      EXERCISE_SESSIONS_MAX,
    ),
  ].join("\n");
}

function needsText(
  view: Ready<ExerciseView>,
  weight: DatedBodyweight | undefined,
): string {
  const { exercise, needed, ladder } = view;
  if (needed === undefined) {
    return `What each rank takes on ${exercise.name} is not known: ${
      weight === undefined
        ? "no body weight is recorded"
        : "it has no complete strength standard"
    }.`;
  }
  const { measure, ranks, current, next } = needed;
  return [
    `What each rank takes on ${exercise.name} at ${round(weight?.bodyweight ?? 0)} kg of body weight, lowest to highest (${MEASURES[measure]}):`,
    ...ranks.map(({ rank, shown, toGo }) => {
      if (shown === null) return `- ${rank}: out of reach on this exercise`;
      const gap =
        current === undefined
          ? ""
          : toGo == null
            ? ", reached"
            : `, ${round(toGo)} to go`;
      return `- ${rank}: ${round(shown)}${gap}`;
    }),
    current === undefined
      ? "No current rank on this exercise."
      : `Now: ${valueText(current.value, measure)}, ${rankText(current, ladder)}.${next === undefined ? "" : ` Next: ${next.rank} at ${round(next.value)}.`}`,
  ].join("\n");
}

function dayLine(d: SessionDay, ladder: readonly string[]): string {
  const at = d.times.length === 0 ? "" : ` at ${d.times.join(" and ")}`;
  return [
    `- ${d.date}${at}: ${d.muscles.join(", ") || "no known muscle"}`,
    `${count(d.exercises, "exercise")}, ${count(d.sets, "set")}, ${count(d.records, "record")}`,
    d.overall === undefined
      ? "no overall rank"
      : `overall ${dayRankText(d.overall, ladder)}`,
  ].join("; ");
}

function sessionText(view: Ready<SessionDayView>): string {
  const { detail, ladder } = view;
  const { day: d, workouts, muscles, others, wouldOverall } = detail;
  const keep =
    d.keep === undefined
      ? "No set of this day counts in the ranking."
      : d.keep.state === "until"
        ? `Counts in the current ranks until a session on ${d.keep.deadline} or later.`
        : d.keep.state === "next"
          ? "Counts in the current ranks until the next session."
          : "No longer counts in the current ranks: too old.";
  return [
    `Session day ${d.date}: ${count(d.workouts, "workout")}, ${count(d.exercises, "exercise")}, ${count(d.sets, "working set")}, ${count(d.records, "record")}. Changes are against the session day before.`,
    d.overall === undefined
      ? `No overall rank after it${wouldOverall === undefined ? "" : `: taken out, it would be ${rankText(wouldOverall, ladder)}`}.`
      : `Overall rank after it: ${dayRankText(d.overall, ladder)}.`,
    keep,
    ...muscles.map(
      ({ muscle, rank, would }) =>
        `- ${muscle}: ${
          rank !== undefined
            ? dayRankText(rank, ladder)
            : would !== undefined
              ? `out of the ranking, would be ${rankText(would, ladder)}`
              : "no rank"
        }`,
    ),
    ...workouts.flatMap((workout) => [
      `Workout${workout.time === undefined ? "" : ` of ${workout.time}`}${workout.out ? " (out of the ranking)" : ""}:`,
      ...workout.exercises.map(({ exercise, sets, ...about }) => {
        const { label, rank, record, share } = about;
        const notes = [
          ...(label === undefined ? [] : [label]),
          ...(rank === undefined ? [] : [sessionRankText(rank, ladder)]),
          ...(record === undefined
            ? []
            : [
                `record: ${valueText(record.value, record.measure)}, before ${valueText(record.previous, record.measure)} on ${record.previousDate}`,
              ]),
          ...(share === undefined ? [] : [shareText(share)]),
        ];
        return `- ${exercise}: ${setsText(sets)}${notes.length === 0 ? "" : ` | ${notes.join(", ")}`}`;
      }),
    ]),
    ...(others.length === 0
      ? []
      : [
          "Exercises not done that day that still moved the overall rank:",
          ...others.map((share) => `- ${share.exercise}: ${shareText(share)}`),
        ]),
  ].join("\n");
}

interface Tally {
  readonly days: Set<IsoDate>;
  sets: number;
  reps: number;
}

const tally = (): Tally => ({ days: new Set(), sets: 0, reps: 0 });

const tallyText = ({ days, sets, reps }: Tally) =>
  `${count(days.size, "session day")}, ${count(sets, "set")}, ${count(reps, "rep")}`;

/** The Monday of a date's week. 1970-01-01 was a Thursday. */
const mondayOf = (date: IsoDate) =>
  dateOf(dayOf(date) - ((dayOf(date) + 3) % 7));

const NO_EXERCISE = "(names unknown to the catalog)";

function countsText({
  sets,
  exercises,
  by,
  only,
  period,
  today,
}: {
  readonly sets: readonly MarkedSet[];
  readonly exercises: ReadonlyMap<string, Exercise>;
  readonly by: "week" | "month" | "muscle" | "exercise";
  readonly only: {
    readonly muscle: string | undefined;
    readonly exercise: string | undefined;
  };
  readonly period: Period;
  readonly today: IsoDate;
}): string {
  // Days before the first session or still to come would lower the means.
  const dates = sets.map((s) => s.set.date);
  const first = dates.reduce((a, b) => (b < a ? b : a), today);
  const last = dates.reduce((a, b) => (b > a ? b : a), today);
  const from =
    period.from === undefined || period.from < first ? first : period.from;
  const to = period.to === undefined || period.to > last ? last : period.to;
  if (from > to) {
    return `Nothing ${periodText(period)}: the sessions go from ${first} to ${last}.`;
  }

  const groups = new Map<string, Tally>();
  const total = tally();
  for (const { set } of sets) {
    if (set.warmup || !inPeriod(set.date, { from, to })) continue;
    const muscle = exercises.get(set.exercise)?.muscle;
    if (only.muscle !== undefined && muscle !== only.muscle) continue;
    if (only.exercise !== undefined && set.exercise !== only.exercise) continue;
    const key = {
      week: mondayOf(set.date),
      month: set.date.slice(0, 7),
      muscle: muscle ?? NO_EXERCISE,
      exercise: set.exercise,
    }[by];
    const group = groups.get(key) ?? tally();
    groups.set(key, group);
    for (const t of [group, total]) {
      t.days.add(set.date);
      t.sets += 1;
      t.reps += set.reps ?? 0;
    }
  }

  const overTime = by === "week" || by === "month";
  const rows = [...groups].sort(([a, x], [b, y]) =>
    overTime ? (a < b ? 1 : -1) : y.sets - x.sets || compareFrench(a, b),
  );
  const weeks = (dayOf(to) - dayOf(from) + 1) / 7;
  const filter = [only.exercise, only.muscle].filter((n) => n !== undefined);
  return [
    `Working sets ${periodText({ from, to })}${filter.length === 0 ? "" : `, only ${filter.join(", ")}`}. Warm-ups are left out; sets out of the ranking are counted.`,
    `Total: ${tallyText(total)}.`,
    ...(weeks < 2
      ? []
      : [
          `Mean per 7 days: ${round(total.days.size / weeks)} session days, ${round(total.sets / weeks)} sets, ${round(total.reps / weeks)} reps.`,
        ]),
    by === "week"
      ? "By week, newest first, named by its Monday. The period may cut the first and the last; a week not listed holds nothing:"
      : by === "month"
        ? "By month, newest first. A month not listed holds nothing:"
        : `By ${by}, most sets first:`,
    ...limited(
      rows.map(([key, group]) => `- ${key}: ${tallyText(group)}`),
      GROUPS_MAX,
    ),
  ].join("\n");
}

function catalogText(
  sets: readonly MarkedSet[],
  exercises: ReadonlyMap<string, Exercise>,
  search = "",
  muscle?: string,
): string {
  const words = plain(search).split(/\s+/);
  const only =
    muscle === undefined ? undefined : muscleNamed(muscle, exercises);
  const last = new Map<string, IsoDate>();
  for (const { set } of sets) {
    if (!set.warmup) last.set(set.exercise, set.date);
  }
  const found = [...exercises.values()]
    .filter(
      (e) =>
        (only === undefined || e.muscle === only) &&
        words.every((word) => plain(e.name).includes(word)),
    )
    // Those the user does come first.
    .sort(
      (a, b) =>
        Number(last.has(b.name)) - Number(last.has(a.name)) ||
        compareFrench(a.name, b.name),
    );
  return [
    `${count(found.length, "exercise")} found among the ${String(exercises.size)} of the catalog.`,
    ...limited(
      found.map((e) => {
        const date = last.get(e.name);
        return `- ${e.name} | ${e.muscle} | ${e.measure === null ? "never ranked" : MEASURES[e.measure]} | ${date === undefined ? "never done" : `last done on ${date}`}`;
      }),
      CATALOG_MAX,
    ),
    `Muscles of the catalog: ${musclesOf(exercises).join(", ")}.`,
  ].join("\n");
}
