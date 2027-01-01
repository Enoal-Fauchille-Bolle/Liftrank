import {
  WINDOW_DAYS,
  type Exercise,
  type IsoDate,
  type Measure,
  type RankedExercise,
  type UnrankedExercise,
} from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import {
  dateOf,
  frenchDate,
  valueAxis,
  type Curve,
  type ExerciseSession,
  type History,
  isCounted,
  type LoggedSet,
  type SetWorth,
  type PerformancePoint,
  type SessionRank,
} from "../history.ts";
import { calculatorPath } from "../calculator.ts";
import { setLabel } from "../marks.ts";
import { sessionPath } from "../sessions.ts";
import { Emblem, LockedPlate, rankColor, rankStyle } from "./emblem.tsx";
import type { ChartChange, ChartData } from "../chart-data.ts";
import type { WeightGap } from "../current-ranks.ts";
import {
  Chart,
  ChartScript,
  endLabelY,
  GapNote,
  ladderColors,
  OVERALL_COPIES,
  rangeOf,
  SingleSession,
} from "./history.tsx";
import { BackLink, Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import type { NeededChart } from "../needed.ts";
import { NeededSection } from "./needed.tsx";
import { localized, text } from "../language.ts";

/** Sessions listed on the page; older ones stay in the history. */
export const SESSION_LIMIT = 20;

/** What the page of one exercise can show, or why it cannot. */
export type ExerciseView =
  | {
      readonly state: "ready";
      readonly exercise: Exercise;
      /** Its row in the current ranking, absent without a set in the window. */
      readonly row: RankedExercise | UnrankedExercise | undefined;
      /** Its standard is still a draft, with fewer than two rows. */
      readonly incompleteStandard?: boolean;
      /** The button that takes it out of the ranking or puts it back; none when it cannot rank. */
      readonly mark?:
        | { readonly to: "out" | "back" | "follow"; readonly out: boolean }
        | undefined;
      /**
       * The "Sessions" list: `true` in its edit mode, `false` with the button that opens
       * it, absent when no listed set can be switched.
       */
      readonly edit?: boolean | undefined;
      /** Taken out by the marks: the rank it would have with every set, and why. */
      readonly retired?:
        { readonly would: RankedExercise; readonly label: string } | undefined;
      readonly curve: Curve;
      /** Set when the current rank uses a later weight than the chart's last point. */
      readonly gap?: WeightGap | undefined;
      /** Best set of each session, for the chart of an exercise without a rank curve. */
      readonly performance: readonly PerformancePoint[];
      /** Whether the calculator offers this exercise, which shows a link to it. */
      readonly calculable: boolean;
      readonly ladder: readonly string[];
      readonly sessions: readonly ExerciseSession[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** The performance each rank needs, absent without a standard or a body weight. */
      readonly needed?: NeededChart | undefined;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

/** The address of an exercise page: the name, encoded. */
export const exercisePath = (name: string) =>
  `/exercise/${encodeURIComponent(name)}`;

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);
const format = (n: number) => numberFormat().format(n);

/** "60 kg × 10 · RIR 2", "12 reps", "1 min 15 s". */
export function setText(set: LoggedSet): string {
  const s = text().exercise;
  const parts: string[] = [];
  const load = set.counted ?? set.load;
  if (load !== null) parts.push(`${format(load)} kg`);
  if (set.reps !== null) {
    parts.push(load === null ? s.reps(set.reps) : `× ${String(set.reps)}`);
  }
  if (set.duration !== null) parts.push(text().home.duration(set.duration));
  const main = parts.join(" ");
  if (main === "") return s.emptySet;
  return set.rir === null ? main : `${main} · ${s.rir(format(set.rir))}`;
}

/** The load entered, when the ranking counts another one. */
export const enteredText = (set: LoggedSet) =>
  set.counted !== undefined && set.load !== null
    ? text().exercise.entered(format(set.load))
    : undefined;

/**
 * A set, with the load entered beside the one counted when they differ. A set taken out
 * of the ranking is dimmed, with the reason unless `shown` says the page gives it already.
 */
export function SetChip({
  set,
  best = false,
  shown = { workout: false, exercise: true },
  ladder,
  emblems,
}: {
  set: LoggedSet;
  best?: boolean;
  shown?: { readonly workout: boolean; readonly exercise: boolean };
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
}) {
  const entered = enteredText(set);
  const out = !isCounted(set);
  const label = setLabel(set.mark, shown);
  const { worth, calculator } = set;
  const content = (
    <>
      {setText(set)}
      {entered !== undefined && <small> {entered}</small>}
      {label !== undefined && <small> · {label}</small>}
      {best && !out && (
        <span class="visually-hidden"> {text().exercise.bestSet}</span>
      )}
      {worth !== undefined && (
        <SetBox
          worth={worth}
          ladder={ladder}
          emblems={emblems}
          opens={calculator !== undefined}
        />
      )}
    </>
  );
  const kind = out ? "off" : best ? "best" : undefined;
  // The set opens the calculator filled with it; the box shows over it either way.
  if (calculator !== undefined) {
    return (
      <li class={kind}>
        <a
          class="set-link"
          href={calculator}
          {...(worth === undefined ? {} : { "data-set-box": "" })}
        >
          {content}
        </a>
      </li>
    );
  }
  return (
    <li
      class={kind}
      {...(worth === undefined ? {} : { "data-set-box": "", tabindex: 0 })}
    >
      {content}
    </li>
  );
}

/**
 * What a set alone is worth, read by screen readers with the set and copied by the
 * script into the box shown over it.
 */
function SetBox({
  worth,
  ladder,
  emblems,
  opens,
}: {
  worth: SetWorth;
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
  /** Whether the set opens the calculator, which the box's last line says. */
  opens: boolean;
}) {
  const s = text().exercise.setBox;
  const { rank, estimate } = worth;
  return (
    <span class="set-box visually-hidden">
      {rank !== undefined && (
        <>
          <span class="tip-date"> {s.eyebrow} </span>
          <span class="tip-score">
            <Emblem
              rank={rank.rank}
              emblem={emblems.get(rank.rank)}
              size={22}
            />
            <strong>
              {text().home.sideRank(
                rank.rank,
                ladder.at(-1) === rank.rank ? undefined : rank.points,
              )}
            </strong>
          </span>
        </>
      )}
      {estimate !== undefined && (
        <span class="tip-estimate">
          {" "}
          {s.estimate[estimate.measure](format(estimate.value))}
        </span>
      )}
      {opens && (
        // The script writes the line for the input used; a link needs no reading of it.
        <span
          class="tip-hint"
          aria-hidden="true"
          data-touch={s.open.touch}
          data-key={s.open.key}
        >
          {s.open.mouse}
        </span>
      )}
    </span>
  );
}

/**
 * A set with its switch, in the edit mode of the day page: checked when it counts. The
 * hidden field carries the state shown, so the server tells a set switched by hand from
 * one left as it was.
 */
export function SetSwitch({
  set,
  id,
  followOn,
}: {
  set: LoggedSet;
  id: number;
  followOn: boolean;
}) {
  const on = isCounted(set);
  const label = setLabel(set.mark, { workout: true, exercise: true });
  return (
    <li class={on ? "set-switch" : "set-switch off"}>
      <label>
        <input
          type="hidden"
          name="set"
          value={`${String(id)}:${on ? "1" : "0"}`}
        />
        <input
          type="checkbox"
          name="set-on"
          value={String(id)}
          checked={on}
          data-follow-on={followOn ? "1" : "0"}
        />
        {setText(set)}
        {label !== undefined && <small> · {label}</small>}
      </label>
    </li>
  );
}

/** What the session's best set alone is worth, or why it ranks nothing. */
export function SessionRankLine({
  rank,
  ladder,
  emblems,
  incomplete = false,
}: {
  rank: SessionRank | undefined;
  /** The exercise's standard is a draft. */
  incomplete?: boolean | undefined;
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
}) {
  if (rank === undefined) return null;
  const home = text().home;
  if (rank.kind === "unranked") {
    return (
      <p class="session-rank unranked">
        <LockedPlate size={22} />
        {`${text().exercise.unranked} · ${home.reason(rank.reason, incomplete)}`}
      </p>
    );
  }
  if (rank.kind === "removed") {
    return (
      <p class="session-rank unranked">
        <LockedPlate size={22} />
        {text().marks.unrankedIfCounted(
          rank.rank,
          ladder.at(-1) === rank.rank ? undefined : rank.points,
        )}
      </p>
    );
  }
  return (
    <p class="session-rank">
      <Emblem rank={rank.rank} emblem={emblems.get(rank.rank)} size={22} />
      <span>
        {home.sideRank(
          rank.rank,
          ladder.at(-1) === rank.rank ? undefined : rank.points,
        )}
      </span>
    </p>
  );
}

/** A set as one line of the session box, with the load entered when it differs. */
function setLine(set: LoggedSet): string {
  const entered = enteredText(set);
  return entered === undefined ? setText(set) : `${setText(set)} ${entered}`;
}

/** Each day's best set, as the sessions list outlines it, for the session box. */
function bestSets(
  dates: readonly IsoDate[],
  sessions: readonly ExerciseSession[],
  emblems: ReadonlyMap<string, RankEmblem>,
): NonNullable<ChartData["best"]> {
  const byDate = new Map(sessions.map((s) => [s.date, s.rank]));
  return dates.map((date) => {
    const rank = byDate.get(date);
    return rank?.kind === "ranked" && rank.best >= 0
      ? [rank.best, rankColor(emblems.get(rank.rank))]
      : null;
  });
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
    labels: text().history.tip,
    ladder,
    colors: ladderColors(ladder, emblems),
    dates: curve.map((p) => frenchDate(p.date)),
    muscles: [],
    exercises: [],
    sessions: [],
    sets: curve.map((p) => (byDate.get(p.date) ?? []).map(setLine)),
    best: bestSets(
      curve.map((p) => p.date),
      sessions,
      emblems,
    ),
    links: curve.map((p) => sessionPath(p.date)),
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

/** A performance in its unit: "44 kg (estimated 1RM)", "17 reps". */
export function measureText(measure: Measure, value: number) {
  const home = text().home;
  switch (measure) {
    case "1rm":
      return `${format(value)} kg ${text().exercise.estimated}`;
    case "reps":
      return `${format(value)} ${home.units.reps}`;
    case "time":
      return home.duration(value);
  }
}

/** "Stronger than ~26%", rounded and capped at 99 so it never reads as stronger than everyone. */
export function strongerText(percentile: number) {
  return text().exercise.stronger(Math.min(99, Math.round(percentile)));
}

/** A performance short enough for a chart, without "(estimated 1RM)": "70 kg". */
export function shortMeasureText(measure: Measure, value: number) {
  return measure === "time"
    ? text().home.duration(value)
    : `${format(value)} ${text().home.units[measure]}`;
}

// Same frame as the rank charts of history.tsx, so both line up on the page.
const LEFT = 78;
const RIGHT = 14;
const TOP = 10;
const BOTTOM = 24;
/** Room the end label needs on the left of its point, else it goes on the right. */
const END_LABEL_SPACE = 110;
const round = (n: number) => Math.round(n * 10) / 10;
/** Id of the performance chart's data on a page that also has the rank chart. */
const LOAD_DATA = "load-data";

/** The best set of each session on a value axis fitted to them, alone or under the rank chart. */
export function PerformanceChart({
  name,
  measure,
  points,
  data,
  copy,
}: {
  name: string;
  measure: Measure;
  /** Id of the chart data, when the page also holds the rank chart's. */
  data?: string;
  points: readonly PerformancePoint[];
  copy: (typeof OVERALL_COPIES)[number];
}) {
  const first = points[0];
  const last = points.at(-1);
  if (first === undefined || last === undefined) return null;
  const { width, height } = copy;
  const { low, high, step } = valueAxis(
    points.map((p) => p.value),
    measure,
  );
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const span = Math.max(1, last.day - first.day);
  const x = (day: number) =>
    round(LEFT + ((day - first.day) / span) * plotWidth);
  const y = (value: number) =>
    round(TOP + ((high - value) / (high - low)) * plotHeight);

  const grid = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  const ticks = [
    { day: first.day, anchor: "start" },
    { day: Math.round((first.day + last.day) / 2), anchor: "middle" },
    { day: last.day, anchor: "end" },
  ];
  const path = points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${String(x(p.day))} ${String(y(p.value))}`,
    )
    .join(" ");
  const valueText = (p: PerformancePoint) => shortMeasureText(measure, p.value);
  const endX = x(last.day);
  const endY = y(last.value);
  const left = endX - LEFT >= END_LABEL_SPACE;

  return (
    <svg
      class={`chart ${copy.className}`}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      data-curve={0}
      data-chart={data}
      role="img"
      aria-label={text().exercise.performanceLabel(
        name,
        points.length,
        valueText(first),
        valueText(last),
      )}
    >
      {grid.map((value) => (
        <>
          <line
            class="rung"
            x1={LEFT}
            x2={width - RIGHT}
            y1={y(value)}
            y2={y(value)}
          />
          <text
            class="value-label"
            x={LEFT - 8}
            y={y(value)}
            text-anchor="end"
            dominant-baseline="middle"
          >
            {shortMeasureText(measure, value)}
          </text>
        </>
      ))}
      {ticks.map((tick) => (
        <text
          class="date"
          x={x(tick.day)}
          y={height - 6}
          text-anchor={tick.anchor}
        >
          {frenchDate(dateOf(tick.day))}
        </text>
      ))}
      <path
        class="area"
        d={`${path} L${String(endX)} ${String(y(low))} L${String(x(first.day))} ${String(y(low))} Z`}
      />
      <path class="line" d={path} />
      {/* One dot per session: a zero-length stroke with round caps. */}
      <path
        class="dots"
        d={points
          .map((p) => `M${String(x(p.day))} ${String(y(p.value))}h0.01`)
          .join("")}
      />
      <circle
        class="end"
        cx={endX}
        cy={endY}
        r="5.5"
        style="fill:var(--surface)"
      />
      <text
        class="end-label"
        x={left ? endX - 10 : endX + 10}
        y={endLabelY(
          endX,
          endY,
          left,
          points.map((p) => ({ x: x(p.day), y: y(p.value) })),
          height - BOTTOM,
        )}
        text-anchor={left ? "end" : "start"}
      >
        {valueText(last)}
      </text>
    </svg>
  );
}

/** Change since the previous session, compared to one decimal as the records page does. */
function performanceChange(
  measure: Measure,
  value: number,
  previous: number | undefined,
): ChartChange {
  const tip = text().history.tip;
  if (previous === undefined) return { text: tip.first, trend: "same" };
  const tenths = Math.round(value * 10) - Math.round(previous * 10);
  if (tenths === 0) return { text: tip.same, trend: "same" };
  const amount = shortMeasureText(measure, Math.abs(tenths) / 10);
  return tenths > 0
    ? { text: text().exercise.gain(amount), trend: "up" }
    : { text: text().exercise.loss(amount), trend: "down" };
}

/** The performance curve, its texts and the sets of each day, for the session box. */
export function performanceChartData(
  points: readonly PerformancePoint[],
  measure: Measure,
  sessions: readonly ExerciseSession[],
  emblems: ReadonlyMap<string, RankEmblem>,
  /** The point before the first one, when the chart does not start at the beginning. */
  before?: PerformancePoint,
): ChartData {
  const byDate = new Map(sessions.map((s) => [s.date, s.sets]));
  return {
    labels: text().history.tip,
    ladder: [],
    colors: ["var(--text)"],
    dates: points.map((p) => frenchDate(p.date)),
    muscles: [],
    exercises: [],
    sessions: [],
    sets: points.map((p) => (byDate.get(p.date) ?? []).map(setLine)),
    best: bestSets(
      points.map((p) => p.date),
      sessions,
      emblems,
    ),
    links: points.map((p) => sessionPath(p.date)),
    scores: points.map((p) => shortMeasureText(measure, p.value)),
    changes: points.map((p, i) =>
      performanceChange(measure, p.value, (points[i - 1] ?? before)?.value),
    ),
    curves: [{ muscle: -1, points: points.map((_, i) => [i, 0, 0] as const) }],
  };
}

function Summary({
  row,
  retired,
  ladder,
  emblems,
}: {
  row: RankedExercise | UnrankedExercise | undefined;
  retired:
    { readonly would: RankedExercise; readonly label: string } | undefined;
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
}) {
  const s = text().exercise;
  const home = text().home;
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
        {ranked !== undefined && (
          <p class="stronger">{strongerText(ranked.percentile)}</p>
        )}
        {retired !== undefined && (
          <>
            <p class="stronger">
              {text().marks.ifCounted(
                retired.would.rank,
                ladder.at(-1) === retired.would.rank
                  ? undefined
                  : retired.would.points,
              )}
            </p>
            <p class="stronger">{retired.label}</p>
          </>
        )}
      </div>
      {retired === undefined && row !== undefined && row.value !== null && (
        <p class="since">
          {s.best} <strong>{measureText(row.measure, row.value)}</strong>
          {s.on(frenchDate(row.bestSetDate))}
        </p>
      )}
    </div>
  );
}

/** The address of an exercise page with its chart choice, and its edit mode when asked. */
export function chartPath(name: string, chart: ChartChoice, edit = false) {
  const query = [
    ...(edit ? ["edit=1"] : []),
    ...(chart === "performance" ? ["chart=performance"] : []),
  ];
  return query.length === 0
    ? exercisePath(name)
    : `${exercisePath(name)}?${query.join("&")}`;
}

/**
 * The sessions of the exercise, newest first, each with its sets: chips, or in the edit
 * mode a switch on each set the ranking could rank.
 */
function SessionList({
  sessions,
  edit,
  ladder,
  emblems,
  incomplete,
}: {
  sessions: readonly ExerciseSession[];
  edit: boolean;
  ladder: readonly string[];
  emblems: ReadonlyMap<string, RankEmblem>;
  /** The exercise's standard is a draft. */
  incomplete: boolean | undefined;
}) {
  return (
    <ol class="sessions">
      {sessions.map((session) => {
        const best = session.rank?.kind === "ranked" ? session.rank.best : -1;
        return (
          <li
            style={
              session.rank?.kind === "ranked"
                ? rankStyle(emblems.get(session.rank.rank))
                : undefined
            }
          >
            <div class="session-head">
              <a class="session-date" href={sessionPath(session.date)}>
                {frenchDate(session.date)}
              </a>
              <SessionRankLine
                rank={session.rank}
                ladder={ladder}
                emblems={emblems}
                incomplete={incomplete}
              />
            </div>
            <ul class="set-list">
              {session.sets.map((set, i) =>
                edit && set.edit !== undefined ? (
                  <SetSwitch
                    set={set}
                    id={set.edit.id}
                    followOn={set.edit.followOn}
                  />
                ) : (
                  <SetChip
                    set={set}
                    best={i === best}
                    ladder={ladder}
                    emblems={emblems}
                  />
                ),
              )}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** The chart shown first when an exercise has both, read from `?chart=`. */
export type ChartChoice = "rank" | "performance";
export const chartChoice = (query: string | undefined): ChartChoice =>
  query === "performance" ? "performance" : "rank";

/**
 * Two links that show one chart or the other. The client script switches them in
 * place; without it, each link loads the page with that chart shown. Both keep the
 * edit mode of the "Sessions" list when it is open.
 */
function ChartSwitch({
  name,
  chart,
  edit,
}: {
  name: string;
  chart: ChartChoice;
  edit: boolean;
}) {
  const s = text().exercise.chartSwitch;
  const options = [
    { value: "rank", label: s.rank, href: chartPath(name, "rank", edit) },
    {
      value: "performance",
      label: s.performance,
      href: chartPath(name, "performance", edit),
    },
  ] as const;
  return (
    <nav class="switch chart-switch" aria-label={s.label}>
      <div>
        {options.map((o) => (
          <a
            href={o.href}
            aria-current={o.value === chart ? "true" : undefined}
            data-pane={o.value}
          >
            <span>{o.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

export function ExercisePage({
  view,
  chart = "rank",
}: {
  view: ExerciseView;
  chart?: ChartChoice;
}) {
  if (view.state !== "ready") {
    return (
      <Layout title={text().appName} nav="ranking">
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const s = text().exercise;
  const { exercise, row, curve, performance, ladder, sessions, emblems } = view;
  const firstPerformance = performance[0];
  // Without a rank curve, the performance itself is drawn: kg, repetitions or seconds.
  const measure =
    curve.length === 0 && firstPerformance !== undefined
      ? exercise.measure
      : null;
  // With one, the performance is drawn under it, with its own session box.
  const load =
    curve.length > 1 && performance.length > 1 ? exercise.measure : null;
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
    <Layout title={`${exercise.name} · ${text().appName}`} nav="ranking">
      <div class="page-top">
        <BackLink href="/" label={s.back} history />
        <p class="eyebrow">{exercise.muscle}</p>
      </div>
      <h1>{exercise.name}</h1>
      {view.mark !== undefined && (
        <form method="post" action="/marks" data-marks="" class="mark-form">
          <input type="hidden" name="kind" value="exercise" />
          <input type="hidden" name="name" value={exercise.name} />
          <input
            type="hidden"
            name="back"
            value={exercisePath(exercise.name)}
          />
          <button
            type="submit"
            class="button quiet"
            name="to"
            value={view.mark.to}
          >
            {view.mark.out ? text().marks.putBack : text().marks.takeOut}
          </button>
        </form>
      )}
      {/* Band and glow only when the exercise has a rank to colour them. */}
      <section
        class={row?.kind === "exercise" ? "panel ranked" : "panel"}
        style={
          row?.kind === "exercise"
            ? rankStyle(emblems.get(row.rank))
            : undefined
        }
      >
        {row?.kind === "exercise" && (
          <div class="band" aria-hidden="true"></div>
        )}
        <Summary
          row={row}
          retired={view.retired}
          ladder={ladder}
          emblems={emblems}
        />
        {row === undefined && view.retired === undefined && (
          <p class="single">{s.notInWindow(WINDOW_DAYS)}</p>
        )}
        {row === undefined &&
          view.retired === undefined &&
          last !== undefined && (
            <p class="last-rank">
              <Emblem
                rank={last.rank}
                emblem={emblems.get(last.rank)}
                size={22}
              />
              <span>
                {s.lastRank(
                  frenchDate(last.date),
                  text().home.sideRank(
                    last.rank,
                    ladder.at(-1) === last.rank ? undefined : last.points,
                  ),
                )}
              </span>
            </p>
          )}
        {row?.kind === "unranked_exercise" && view.retired === undefined && (
          <p class="single">
            {text().home.reason(row.reason, view.incompleteStandard)}
          </p>
        )}
        {/* After the rank and best performance the calculator starts from, before the charts. */}
        {view.calculable && (
          <p class="calc-link">
            <a class="button quiet" href={calculatorPath(exercise.name)}>
              {s.calculate}
            </a>
          </p>
        )}
        {history !== undefined &&
          last !== undefined &&
          (curve.length === 1 ? (
            <SingleSession point={last} />
          ) : (
            <>
              {load !== null && (
                <ChartSwitch
                  name={exercise.name}
                  chart={chart}
                  edit={view.edit === true}
                />
              )}
              {/* With both charts, only the chosen one shows. */}
              <div
                class="chart-pane"
                data-pane="rank"
                hidden={load !== null && chart !== "rank"}
              >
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
              </div>
              {/* The section of what each rank needs loads the script when it is there. */}
              <ChartScript
                data={exerciseChartData(curve, ladder, sessions, emblems)}
                loader={view.needed === undefined}
              />
              {load !== null && (
                <>
                  <div
                    class="chart-pane"
                    data-pane="performance"
                    hidden={chart !== "performance"}
                  >
                    {OVERALL_COPIES.map((copy) => (
                      <PerformanceChart
                        name={exercise.name}
                        measure={load}
                        points={performance}
                        data={LOAD_DATA}
                        copy={copy}
                      />
                    ))}
                  </div>
                  <ChartScript
                    data={performanceChartData(
                      performance,
                      load,
                      sessions,
                      emblems,
                    )}
                    id={LOAD_DATA}
                    loader={false}
                  />
                </>
              )}
            </>
          ))}
        {measure !== null &&
          firstPerformance !== undefined &&
          (performance.length === 1 ? (
            <p class="single">
              {text().history.single(frenchDate(firstPerformance.date))}
            </p>
          ) : (
            <>
              {OVERALL_COPIES.map((copy) => (
                <PerformanceChart
                  name={exercise.name}
                  measure={measure}
                  points={performance}
                  copy={copy}
                />
              ))}
              <ChartScript
                data={performanceChartData(
                  performance,
                  measure,
                  sessions,
                  emblems,
                )}
                loader={view.needed === undefined}
              />
            </>
          ))}
      </section>
      <GapNote gap={view.gap} />
      <section>
        <div class="section-head">
          <h2>{s.sessions}</h2>
          <span class="count">{sessions.length}</span>
        </div>
        {sessions.length === 0 ? (
          <p>{s.noSessions}</p>
        ) : view.edit === true ? (
          <form method="post" action="/marks" data-marks="">
            <input
              type="hidden"
              name="back"
              value={chartPath(exercise.name, chart)}
              data-keep-chart=""
            />
            <p class="muted">{s.editHint}</p>
            {sessions.length > SESSION_LIMIT && (
              <p class="muted">{s.latest(SESSION_LIMIT)}</p>
            )}
            <SessionList
              sessions={shown}
              edit
              ladder={ladder}
              emblems={emblems}
              incomplete={view.incompleteStandard}
            />
            <div class="mark-actions">
              <a
                class="button quiet"
                href={chartPath(exercise.name, chart)}
                data-swap=""
                data-keep-chart=""
              >
                {text().sessions.edit.cancel}
              </a>
              <button type="submit" class="button">
                {text().sessions.edit.save}
              </button>
            </div>
          </form>
        ) : (
          <>
            {view.edit === false && (
              <p class="day-edit-link">
                {/* Drawn as a button; a link, so it opens in place with swap.js and without it. */}
                <a
                  class="button quiet"
                  href={chartPath(exercise.name, chart, true)}
                  data-swap=""
                  data-keep-chart=""
                >
                  {text().sessions.edit.start}
                </a>
              </p>
            )}
            {sessions.length > SESSION_LIMIT && (
              <p class="muted">{s.latest(SESSION_LIMIT)}</p>
            )}
            <SessionList
              sessions={shown}
              edit={false}
              ladder={ladder}
              emblems={emblems}
              incomplete={view.incompleteStandard}
            />
          </>
        )}
      </section>
      {view.needed !== undefined && (
        <NeededSection
          name={exercise.name}
          chart={view.needed}
          emblems={emblems}
        />
      )}
      {/* Turns the back arrow into the browser's Back when a page of this site came before. */}
      <script type="module" src="/static/back.js"></script>
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/marks.js"></script>
      <script type="module" src="/static/sets.js"></script>
    </Layout>
  );
}
