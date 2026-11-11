import {
  WINDOW_DAYS,
  type Exercise,
  type Measure,
  type RankedExercise,
  type UnrankedExercise,
} from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import {
  frenchDate,
  type Curve,
  type ExerciseSession,
  type History,
  type LoggedSet,
} from "../history.ts";
import { strings } from "../strings.ts";
import { Emblem, LockedPlate, rankColor } from "./emblem.tsx";
import type { ChartData } from "../chart-data.ts";
import {
  Chart,
  ChartScript,
  ladderColors,
  OVERALL_COPIES,
  rangeOf,
  SingleSession,
} from "./history.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** Sessions listed on the page; older ones stay in the history. */
export const SESSION_LIMIT = 20;

/** What the page of one exercise can show, or why it cannot. */
export type ExerciseView =
  | {
      readonly state: "ready";
      readonly exercise: Exercise;
      /** Its row in the current ranking, absent without a set in the window. */
      readonly row: RankedExercise | UnrankedExercise | undefined;
      readonly curve: Curve;
      readonly ladder: readonly string[];
      readonly sessions: readonly ExerciseSession[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

/** The address of an exercise page: the name, encoded. */
export const exercisePath = (name: string) =>
  `/exercise/${encodeURIComponent(name)}`;

const numberFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});
const format = (n: number) => numberFormat.format(n);

/** "60 kg × 10 · RIR 2", "12 rép.", "1 min 15 s". */
function setText(set: LoggedSet): string {
  const s = strings.exercise;
  const parts: string[] = [];
  const load = set.counted ?? set.load;
  if (load !== null) parts.push(`${format(load)} kg`);
  if (set.reps !== null) {
    parts.push(load === null ? s.reps(set.reps) : `× ${String(set.reps)}`);
  }
  if (set.duration !== null) parts.push(strings.home.duration(set.duration));
  const main = parts.join(" ");
  if (main === "") return s.emptySet;
  return set.rir === null ? main : `${main} · ${s.rir(format(set.rir))}`;
}

/** The load entered, when the ranking counts another one. */
const enteredText = (set: LoggedSet) =>
  set.counted !== undefined && set.load !== null
    ? strings.exercise.entered(format(set.load))
    : undefined;

/** A set, with the load entered beside the one counted when they differ. */
function SetChip({ set }: { set: LoggedSet }) {
  const entered = enteredText(set);
  return (
    <li>
      {setText(set)}
      {entered !== undefined && <small> {entered}</small>}
    </li>
  );
}

/** The curve and the sets of each of its days, for the session box drawn by the script. */
export function exerciseChartData(
  curve: Curve,
  ladder: readonly string[],
  sessions: readonly ExerciseSession[],
  emblems: ReadonlyMap<string, RankEmblem>,
): ChartData {
  const byDate = new Map(sessions.map((s) => [s.date, s.sets]));
  const rankIndex = new Map(ladder.map((rank, i) => [rank, i]));
  return {
    labels: strings.history.tip,
    ladder,
    colors: ladderColors(ladder, emblems),
    dates: curve.map((p) => frenchDate(p.date)),
    muscles: [],
    exercises: [],
    sessions: [],
    sets: curve.map((p) =>
      (byDate.get(p.date) ?? []).map((set) => {
        const entered = enteredText(set);
        return entered === undefined
          ? setText(set)
          : `${setText(set)} ${entered}`;
      }),
    ),
    curves: [
      {
        muscle: -1,
        points: curve.map(
          (p, i) => [i, rankIndex.get(p.rank) ?? 0, p.points] as const,
        ),
      },
    ],
  };
}

/** A performance in its unit: "44 kg (1RM estimé)", "17 rép.". */
export function measureText(measure: Measure, value: number) {
  const home = strings.home;
  switch (measure) {
    case "1rm":
      return `${format(value)} kg ${strings.exercise.estimated}`;
    case "reps":
      return `${format(value)} ${home.units.reps}`;
    case "time":
      return home.duration(value);
  }
}

function Summary({
  row,
  ladder,
  emblems,
}: {
  row: RankedExercise | UnrankedExercise | undefined;
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
}) {
  const s = strings.exercise;
  const home = strings.home;
  const ranked = row?.kind === "exercise" ? row : undefined;
  return (
    <div class="panel-head">
      <div class="panel-plate">
        {ranked === undefined ? (
          <LockedPlate size={56} />
        ) : (
          <Emblem
            rank={ranked.rank}
            emblem={emblems.get(ranked.rank)}
            size={56}
          />
        )}
      </div>
      <div>
        <p class="eyebrow">{s.current}</p>
        <p class="panel-rank">
          {ranked === undefined ? (
            s.unranked
          ) : (
            <>
              {ranked.rank}{" "}
              <span>
                {ladder.at(-1) === ranked.rank
                  ? home.topRank
                  : `${String(ranked.points)}${home.outOf}`}
              </span>
            </>
          )}
        </p>
      </div>
      {row !== undefined && row.value !== null && (
        <p class="since">
          {s.best} <strong>{measureText(row.measure, row.value)}</strong>
          {s.on(frenchDate(row.bestSetDate))}
        </p>
      )}
    </div>
  );
}

export function ExercisePage({ view }: { view: ExerciseView }) {
  if (view.state !== "ready") {
    return (
      <Layout title={strings.appName} nav="ranking">
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const s = strings.exercise;
  const { exercise, row, curve, ladder, sessions, emblems } = view;
  const first = curve[0];
  const last = curve.at(-1);
  // The chart spans this exercise's own sessions, on the rungs it reached.
  const history: History | undefined =
    first === undefined || last === undefined
      ? undefined
      : {
          ladder,
          firstDay: first.day,
          lastDay: last.day,
          overall: curve,
          muscles: [],
        };
  const shown = sessions.slice(0, SESSION_LIMIT);

  return (
    <Layout title={`${exercise.name} · ${strings.appName}`} nav="ranking">
      <p class="eyebrow">{exercise.muscle}</p>
      <h1>{exercise.name}</h1>
      {/* Band and glow only when the exercise has a rank to colour them. */}
      <section
        class={row?.kind === "exercise" ? "panel ranked" : "panel"}
        style={
          row?.kind === "exercise"
            ? `--rank:${rankColor(emblems.get(row.rank))}`
            : undefined
        }
      >
        {row?.kind === "exercise" && (
          <div class="band" aria-hidden="true"></div>
        )}
        <Summary row={row} ladder={ladder} emblems={emblems} />
        {row === undefined && (
          <p class="single">{s.notInWindow(WINDOW_DAYS)}</p>
        )}
        {row?.kind === "unranked_exercise" && (
          <p class="single">{strings.home.reason(row.reason)}</p>
        )}
        {history !== undefined &&
          last !== undefined &&
          (curve.length === 1 ? (
            <SingleSession point={last} />
          ) : (
            <>
              {OVERALL_COPIES.map((copy) => (
                <Chart
                  name={exercise.name}
                  index={0}
                  curve={curve}
                  history={history}
                  emblems={emblems}
                  range={rangeOf([curve], ladder.length)}
                  copy={copy}
                />
              ))}
              <ChartScript
                data={exerciseChartData(curve, ladder, sessions, emblems)}
              />
            </>
          ))}
      </section>
      <section>
        <div class="section-head">
          <h2>{s.sessions}</h2>
          <span class="count">{sessions.length}</span>
        </div>
        {sessions.length === 0 ? (
          <p>{s.noSessions}</p>
        ) : (
          <>
            {sessions.length > SESSION_LIMIT && (
              <p class="muted">{s.latest(SESSION_LIMIT)}</p>
            )}
            <ol class="sessions">
              {shown.map((session) => (
                <li>
                  <span class="session-date">{frenchDate(session.date)}</span>
                  <ul class="set-list">
                    {session.sets.map((set) => (
                      <SetChip set={set} />
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </Layout>
  );
}
