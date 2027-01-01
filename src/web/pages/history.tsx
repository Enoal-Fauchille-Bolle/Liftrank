import type { Marks } from "../../db/marks.ts";
import { addDays, WINDOW_DAYS, type IsoDate } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import { kgText } from "../bodyweight-form.ts";
import { ofMuscle, type CardExercises } from "../card-exercises.ts";
import type { ChartData, CompareData, CompareLine } from "../chart-data.ts";
import type { WeightGap } from "../current-ranks.ts";
import type { Future } from "../future.ts";
import {
  dateOf,
  dayOf,
  doneDates,
  frenchDate,
  lastChange,
  pointsChange,
  sparkline,
  type Curve,
  type CurvePoint,
  type History,
  type SessionExercise,
  type Sparkline as SparklineData,
} from "../history.ts";
import { exerciseLabel } from "../marks.ts";
import { muscleAnchor, sessionPath } from "../sessions.ts";
import {
  Emblem,
  GaugePlate,
  LockedPlate,
  rankColor,
  rankStyle,
} from "./emblem.tsx";
import { exercisePath } from "./exercise.tsx";
import { shortDate } from "./home.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import { localized, text } from "../language.ts";
import { compareFrench } from "../collate.ts";

/** What the history page can show: the charts, or why there are none. */
export type HistoryView =
  | {
      readonly state: "ready";
      readonly history: History;
      readonly sessions: Sessions;
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** Set when the current ranks use a later weight than the chart's last point. */
      readonly gap?: WeightGap | undefined;
      /** The rank if the next session comes later, shown under "Ahead". */
      readonly future?: Future | undefined;
      /** The exercises of each muscle card, as the Ranking page lists them. */
      readonly cards: CardExercises;
      /** The rank curve of each listed exercise. */
      readonly curves: ReadonlyMap<string, Curve>;
      readonly marks: Marks;
      /** Date of the current ranks: the last session. */
      readonly reference: IsoDate;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

type Emblems = ReadonlyMap<string, RankEmblem>;
type Sessions = ReadonlyMap<IsoDate, readonly SessionExercise[]>;

/** The part of the page shown first, read from `?view=`. */
export type HistoryPane = "history" | "compare" | "future";
export const historyPane = (query: string | undefined): HistoryPane =>
  query === "future" || query === "compare" ? query : "history";

/** One copy of a chart, and the class that tells which window widths show it. */
export interface Copy {
  readonly className: string;
  readonly width: number;
  readonly height: number;
}

/**
 * A chart is drawn in a fixed box that the page scales, text included. Each copy suits a
 * range of widths, so its labels stay between about 11 and 17 px (see style.ts).
 */
export const OVERALL_COPIES: readonly Copy[] = [
  { className: "only-narrow", width: 360, height: 210 },
  { className: "only-medium", width: 540, height: 240 },
  { className: "only-large", width: 740, height: 260 },
  { className: "only-wide", width: 1000, height: 280 },
];
/** Muscle cards take the whole width from 600 to 799 px, and columns otherwise. */
const MUSCLE_COPIES: readonly Copy[] = [
  { className: "fit-column", width: 360, height: 200 },
  { className: "fit-row", width: 540, height: 260 },
];
const LEFT = 78;
const RIGHT = 14;
const TOP = 10;
const BOTTOM = 24;
/** Smallest band height that still fits a label. */
const LABEL_SPACE = 14;
/** Room the end label needs on the left of its point, else it goes on the right. */
const END_LABEL_SPACE = 110;
/** Highest baseline of the end label that keeps its letters inside the chart. */
const LABEL_TOP = 12;

const round = (n: number) => Math.round(n * 10) / 10;

/** The rungs a chart shows, as ladder indexes: `low` included, `high` excluded. */
interface Range {
  readonly low: number;
  readonly high: number;
}

/** Only the ranks reached, plus one above and one below, so the lines fill the chart. */
export function rangeOf(curves: readonly Curve[], rungs: number): Range {
  const heights = curves.flatMap((curve) => curve.map((p) => p.height));
  const low = Math.max(0, Math.floor(Math.min(...heights)) - 1);
  const high = Math.min(
    rungs,
    Math.max(low + 3, Math.floor(Math.max(...heights)) + 2),
  );
  return { low, high };
}

/** Exactly the whole ranks the curves pass through, each from 0 to 100 points. */
export function wholeRanksOf(curves: readonly Curve[], rungs: number): Range {
  const heights = curves.flatMap((curve) => curve.map((p) => p.height));
  const low = Math.floor(Math.min(...heights));
  return { low, high: Math.min(rungs, Math.floor(Math.max(...heights)) + 1) };
}

/** Points marked inside the band when a chart shows a single rank. */
const MARKS = [25, 50, 75];

const isTop = (history: History, rank: string) =>
  history.ladder.at(-1) === rank;

/** "Silver 1 · 79", or the rank alone at the top of the scale. */
const endText = (history: History, p: CurvePoint) =>
  isTop(history, p.rank) ? p.rank : `${p.rank} · ${String(p.points)}`;

/** Where a day and a ladder height fall in one copy of a chart, `range` filling its height. */
function plotScale(history: History, range: Range, copy: Copy) {
  const { width, height } = copy;
  const { low, high } = range;
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const span = Math.max(1, history.lastDay - history.firstDay);
  return {
    plotWidth,
    bandHeight: plotHeight / (high - low),
    x: (day: number) =>
      round(LEFT + ((day - history.firstDay) / span) * plotWidth),
    y: (h: number) => round(TOP + ((high - h) / (high - low)) * plotHeight),
  };
}

/**
 * The bands of the ranks in `range`, their names, and the dates along the bottom; the
 * band of the ladder index `current` stands out.
 */
function Grid({
  history,
  emblems,
  range,
  copy,
  current,
}: {
  history: History;
  emblems: Emblems;
  range: Range;
  copy: Copy;
  current: number;
}) {
  const s = text().history;
  const { width, height } = copy;
  const { low, high } = range;
  const { plotWidth, bandHeight, x, y } = plotScale(history, range, copy);
  // A single rank reads in points: marks on the axis, the rank name inside the band.
  const single = high - low === 1;
  const step = Math.ceil(LABEL_SPACE / bandHeight);
  const bands = Array.from({ length: high - low }, (_, i) => low + i);
  const ticks =
    history.lastDay === history.firstDay
      ? [{ day: history.firstDay, anchor: "start" }]
      : [
          { day: history.firstDay, anchor: "start" },
          {
            day: Math.round((history.firstDay + history.lastDay) / 2),
            anchor: "middle",
          },
          { day: history.lastDay, anchor: "end" },
        ];
  return (
    <>
      {bands.map((i) => {
        const rank = history.ladder[i] ?? "";
        return (
          <>
            <rect
              class={i === current ? "current" : "band"}
              x={LEFT}
              y={y(i + 1)}
              width={plotWidth}
              height={round(bandHeight)}
              style={`--rank:${rankColor(emblems.get(rank))}`}
            />
            <line
              class="rung"
              x1={LEFT}
              x2={width - RIGHT}
              y1={y(i)}
              y2={y(i)}
            />
            {single ? (
              <>
                <text
                  class={i === current ? "rank-label is-current" : "rank-label"}
                  x={LEFT + 6}
                  y={y(i + 1) + 12}
                  dominant-baseline="middle"
                >
                  {rank}
                </text>
                {MARKS.map((points) => (
                  <>
                    <line
                      class="mark"
                      x1={LEFT}
                      x2={width - RIGHT}
                      y1={y(i + points / 100)}
                      y2={y(i + points / 100)}
                    />
                    <text
                      class="value-label"
                      x={LEFT - 8}
                      y={y(i + points / 100)}
                      text-anchor="end"
                      dominant-baseline="middle"
                    >
                      {s.mark(points)}
                    </text>
                  </>
                ))}
              </>
            ) : (
              (i - low) % step === 0 && (
                <text
                  class={i === current ? "rank-label is-current" : "rank-label"}
                  x={LEFT - 8}
                  y={y(i + 0.5)}
                  text-anchor="end"
                  dominant-baseline="middle"
                >
                  {rank}
                </text>
              )
            )}
          </>
        );
      })}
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
    </>
  );
}

export function Chart({
  name,
  index,
  data,
  curve,
  history,
  emblems,
  range,
  copy,
  future,
}: {
  name: string;
  /** Position of the curve in the chart data that the script reads, if any. */
  index?: number;
  /** Id of that chart data, when the page holds more than one. */
  data?: string;
  curve: Curve;
  history: History;
  emblems: Emblems;
  range: Range;
  copy: Copy;
  /**
   * Drawn after the curve as a dashed line of steps: each rank holds until the next
   * step, then the line runs flat to `endDay`, where nothing is ranked any more.
   */
  future?: { readonly steps: Curve; readonly endDay: number } | undefined;
}) {
  const s = text().history;
  const { width, height } = copy;
  const { low } = range;
  const { x, y } = plotScale(history, range, copy);

  const first = curve[0];
  const last = curve.at(-1);
  const rankText = (p: CurvePoint) => text().home.rank(p.rank, p.points);
  const label =
    first === undefined || last === undefined
      ? name
      : curve.length === 1
        ? s.singleLabel(name, rankText(first))
        : s.chartLabel(name, curve.length, rankText(first), rankText(last));
  const current = last === undefined ? -1 : history.ladder.indexOf(last.rank);
  const path = curve
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${String(x(p.day))} ${String(y(p.height))}`,
    )
    .join(" ");

  return (
    <svg
      class={`chart ${copy.className}`}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      data-curve={index}
      data-chart={data}
      role="img"
      aria-label={label}
    >
      <Grid
        history={history}
        emblems={emblems}
        range={range}
        copy={copy}
        current={current}
      />
      {first !== undefined && last !== undefined && curve.length > 1 && (
        <>
          <path
            class="area"
            d={`${path} L${String(x(last.day))} ${String(y(low))} L${String(x(first.day))} ${String(y(low))} Z`}
          />
          <path class="line" d={path} />
          {/* One dot per session: a zero-length stroke with round caps. */}
          <path
            class="dots"
            d={curve
              .map((p) => `M${String(x(p.day))} ${String(y(p.height))}h0.01`)
              .join("")}
          />
        </>
      )}
      {future !== undefined && last !== undefined && (
        <>
          <path
            class="future"
            d={`M${String(x(last.day))} ${String(y(last.height))}${future.steps
              .map((p) => `H${String(x(p.day))} V${String(y(p.height))}`)
              .join(" ")} H${String(x(future.endDay))}`}
          />
          <path
            class="dots future-dots"
            d={future.steps
              .map((p) => `M${String(x(p.day))} ${String(y(p.height))}h0.01`)
              .join("")}
          />
          {/* Every point the session box can show, read by the script. */}
          <path
            class="hover-path"
            d={[...curve, ...future.steps]
              .map(
                (p, i) =>
                  `${i === 0 ? "M" : "L"}${String(x(p.day))} ${String(y(p.height))}`,
              )
              .join(" ")}
          />
        </>
      )}
      {last !== undefined && (
        <EndPoint
          x={x(last.day)}
          y={y(last.height)}
          line={curve.map((p) => ({ x: x(p.day), y: y(p.height) }))}
          bottom={height - BOTTOM}
          text={endText(history, last)}
          color={rankColor(emblems.get(last.rank))}
        />
      )}
    </svg>
  );
}

/** Heights of the line within `from` to `to`, at its points and at both ends. */
function lineHeights(
  line: readonly { x: number; y: number }[],
  from: number,
  to: number,
): number[] {
  const heights: number[] = [];
  line.forEach((b, i) => {
    const a = line[i - 1];
    if (a === undefined || b.x < from || a.x > to) return;
    for (const at of [Math.max(a.x, from), Math.min(b.x, to)]) {
      const t = b.x === a.x ? 1 : (at - a.x) / (b.x - a.x);
      heights.push(a.y + t * (b.y - a.y));
    }
  });
  return heights;
}

/**
 * Baseline of the end label: above the point by default, below when the line takes the
 * space above under the label and leaves the space below, on whichever side fits.
 */
export function endLabelY(
  x: number,
  y: number,
  left: boolean,
  line: readonly { x: number; y: number }[],
  bottom: number,
): number {
  const under = left
    ? lineHeights(line, x - END_LABEL_SPACE, x)
    : lineHeights(line, x, x + END_LABEL_SPACE);
  const lineAbove = under.some((h) => h < y - 4);
  const lineBelow = under.some((h) => h > y + 4);
  const fitsAbove = y - 10 >= LABEL_TOP;
  const fitsBelow = y + 20 <= bottom;
  const below = fitsBelow && (!fitsAbove || (lineAbove && !lineBelow));
  return below ? y + 20 : y - 10;
}

/** The last point in its rank colour, with the rank and points beside it. */
export function EndPoint({
  x,
  y,
  line,
  bottom,
  text,
  color,
}: {
  x: number;
  y: number;
  /** The drawn line, so the label goes on the side it leaves free. */
  line: readonly { x: number; y: number }[];
  /** Bottom edge of the plot. */
  bottom: number;
  text: string;
  color: string;
}) {
  const left = x - LEFT >= END_LABEL_SPACE;
  const labelY = endLabelY(x, y, left, line, bottom);
  return (
    <>
      <circle class="end" cx={x} cy={y} r="5.5" style={`fill:${color}`} />
      <text
        class="end-label"
        x={left ? x - 10 : x + 10}
        y={labelY}
        text-anchor={left ? "end" : "start"}
      >
        {text}
      </text>
    </>
  );
}

export function SingleSession({ point }: { point: CurvePoint }) {
  return <p class="single">{text().history.single(frenchDate(point.date))}</p>;
}

/** "79 / 100 Points", or "Top rank" at the top of the scale. */
function score(history: History, p: CurvePoint) {
  return isTop(history, p.rank)
    ? text().home.topRank
    : `${String(p.points)}${text().home.outOf}`;
}

export function HistoryPage({
  view,
  pane = "history",
  muscle,
}: {
  view: HistoryView;
  pane?: HistoryPane;
  /** The muscle "Compare" shows first, from `?muscle=`; "Muscles" otherwise. */
  muscle?: string | undefined;
}) {
  const s = text().history;
  const home = text().home;
  if (view.state !== "ready") {
    return (
      <Layout title={`${s.title} · ${text().appName}`} nav="history">
        <h1>{s.title}</h1>
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const { history, sessions, emblems, future } = view;
  // "Compare" needs a muscle, "Ahead" a session still to come.
  const panes: HistoryPane[] = [
    "history",
    ...(history.muscles.length > 0 ? (["compare"] as const) : []),
    ...(future !== undefined ? (["future"] as const) : []),
  ];
  const shown = panes.includes(pane) ? pane : "history";
  const past = (
    <>
      <OverallPanel history={history} emblems={emblems} />
      <GapNote gap={view.gap} />
      <MuscleCharts history={history} emblems={emblems} trends={view} />
    </>
  );
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="history">
      <h1>{s.title}</h1>
      {history.overall.length === 0 ? (
        <p>{home.noRanked}</p>
      ) : panes.length === 1 ? (
        <>
          {past}
          <ChartScript data={chartData(history, sessions, emblems)} />
        </>
      ) : (
        <>
          <PaneSwitch panes={panes} pane={shown} />
          <div
            class="chart-pane"
            data-pane="history"
            hidden={shown !== "history"}
          >
            {past}
          </div>
          {panes.includes("compare") && (
            <div
              class="chart-pane"
              data-pane="compare"
              hidden={shown !== "compare"}
            >
              <ComparePane view={view} muscle={muscle} />
            </div>
          )}
          {future !== undefined && (
            <div
              class="chart-pane"
              data-pane="future"
              hidden={shown !== "future"}
            >
              <FuturePanel
                future={future}
                history={history}
                emblems={emblems}
              />
              <FutureList future={future} ladder={history.ladder} />
            </div>
          )}
          <ChartScript data={chartData(history, sessions, emblems)} />
          {panes.includes("compare") && (
            <ChartScript
              id={COMPARE_DATA}
              loader={false}
              data={compareData(history, compareGroups(view))}
            />
          )}
          {future !== undefined && (
            <ChartScript
              id={FUTURE_DATA}
              loader={false}
              data={chartData(
                futureHistory(history, future),
                sessions,
                emblems,
                new Set(future.steps.map((p) => p.date)),
              )}
            />
          )}
        </>
      )}
    </Layout>
  );
}

const FUTURE_DATA = "future-data";
const COMPARE_DATA = "compare-data";

/**
 * Links that show the history, the comparison or what comes next. The chart script
 * switches them in place; without it, each link loads the page with that part shown.
 */
function PaneSwitch({
  panes,
  pane,
}: {
  panes: readonly HistoryPane[];
  pane: HistoryPane;
}) {
  const s = text().history.future;
  const all = [
    { value: "history", label: s.history, href: "/history" },
    {
      value: "compare",
      label: text().history.compare.pane,
      href: "/history?view=compare",
    },
    { value: "future", label: s.future, href: "/history?view=future" },
  ] as const;
  const options = all.filter((o) => panes.includes(o.value));
  return (
    <nav class="switch pane-switch" aria-labelledby="pane-label">
      <p id="pane-label" class="switch-label">
        {s.show}
      </p>
      <div>
        {options.map((o) => (
          <a
            href={o.href}
            aria-current={o.value === pane ? "true" : undefined}
            data-pane={o.value}
          >
            <span>{o.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

/** The overall curve of the current window, its days shown from the window's start. */
function futureHistory(history: History, future: Future): History {
  return {
    ...history,
    firstDay: dayOf(future.windowStart),
    lastDay: dayOf(future.end),
    overall: [
      ...history.overall.filter((p) => p.date >= future.windowStart),
      ...future.steps,
    ],
    muscles: [],
  };
}

const shortDay = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
);
const short = (date: IsoDate) =>
  shortDay().format(new Date(`${date}T00:00:00Z`));

/** The last 28 days, then the rank if the next session comes on each later date. */
function FuturePanel({
  future,
  history,
  emblems,
}: {
  future: Future;
  history: History;
  emblems: Emblems;
}) {
  const s = text().history.future;
  const shown = futureHistory(history, future);
  const curve = history.overall.filter((p) => p.date >= future.windowStart);
  const range = rangeOf([shown.overall], history.ladder.length);
  return (
    <section
      class="panel ranked future-panel"
      style={rankStyle(emblems.get(future.now.rank))}
    >
      <div class="band" aria-hidden="true"></div>
      <div class="panel-head">
        <p class="eyebrow">{s.eyebrow}</p>
        <p class="hint">{s.legend}</p>
      </div>
      {OVERALL_COPIES.map((copy) => (
        <Chart
          name={text().home.overall}
          index={0}
          data={FUTURE_DATA}
          curve={curve}
          history={shown}
          emblems={emblems}
          range={range}
          copy={copy}
          future={{ steps: future.steps, endDay: dayOf(future.end) }}
        />
      ))}
    </section>
  );
}

/** One row per span of dates the overall rank holds, with what changes it. */
function FutureList({
  future,
  ladder,
}: {
  future: Future;
  ladder: readonly string[];
}) {
  const s = text().history.future;
  const causes = text().history.tip.causes;
  const rows = [future.now, ...future.steps];
  const signed = (n: number) =>
    `${n < 0 ? "−" : "+"}${String(Math.abs(n))} pts`;
  return (
    <section class="future-list">
      <h2>{s.listTitle}</h2>
      <p class="hint">{s.listHint}</p>
      <ol class="card">
        {rows.map((p, i) => {
          const next = rows[i + 1]?.date ?? future.end;
          const lastDay = addDays(next, -1);
          const when =
            i === 0
              ? s.before(short(next))
              : p.date === lastDay
                ? s.on(short(p.date))
                : s.span(short(p.date), short(lastDay));
          const previous = rows[i - 1];
          const change =
            previous === undefined
              ? undefined
              : pointsChange(ladder, previous, p);
          return (
            <li>
              <p class="future-head">
                <span class="future-when">{when}</span>
                {change !== undefined && (
                  <span
                    class={`entry-change ${change > 0 ? "up" : change < 0 ? "down" : "same"}`}
                  >
                    {signed(change)}
                  </span>
                )}
              </p>
              <p class="entry-rank">
                {ladder.at(-1) === p.rank
                  ? p.rank
                  : text().home.sideRank(p.rank, p.points)}
              </p>
              {(p.split ?? []).length > 0 && (
                <ul class="future-causes">
                  {(p.split ?? []).map((share) => (
                    <li>
                      <span>
                        {share.exercise} ·{" "}
                        {share.cause === "new"
                          ? text().history.tip.fresh
                          : causes[share.cause]}
                      </span>
                      <span class={share.points > 0 ? "up" : "down"}>
                        {signed(share.points)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
        <li>
          <p class="future-head">
            <span class="future-when">{s.from(short(future.end))}</span>
          </p>
          <p class="entry-rank muted">{s.unranked}</p>
        </li>
      </ol>
    </section>
  );
}

/** Under a chart: the weight of its last point, and the later one the current ranks use. */
export function GapNote({ gap }: { gap: WeightGap | undefined }) {
  if (gap === undefined) return null;
  return (
    <p class="hint gap-note">
      {text().history.weightGap(
        kgText(gap.chartWeight),
        frenchDate(gap.chartDate),
        kgText(gap.latestWeight),
        frenchDate(gap.latestDate),
      )}
    </p>
  );
}

/** The overall rank, how it moved since the first session, and its chart. */
function OverallPanel({
  history,
  emblems,
}: {
  history: History;
  emblems: Emblems;
}) {
  const home = text().home;
  const curve = history.overall;
  const first = curve[0];
  const last = curve.at(-1);
  if (first === undefined || last === undefined) return null;
  const previous = curve.at(-2);
  const change =
    previous === undefined
      ? undefined
      : pointsChange(history.ladder, previous, last);
  const range = rangeOf([curve], history.ladder.length);
  return (
    <section class="panel ranked" style={rankStyle(emblems.get(last.rank))}>
      <div class="band" aria-hidden="true"></div>
      <div class="panel-head">
        <div class="panel-plate">
          <Emblem rank={last.rank} emblem={emblems.get(last.rank)} size={56} />
        </div>
        <div>
          <p class="eyebrow">{home.overallEyebrow}</p>
          <p class="panel-rank">
            {last.rank} <span>{score(history, last)}</span>
          </p>
        </div>
        {curve.length > 1 && (
          <p class="since">
            {text().history.since(frenchDate(first.date))}{" "}
            <strong>{`${first.rank} → ${last.rank}`}</strong>
          </p>
        )}
        {previous !== undefined && change !== undefined && (
          <p class="since">
            {text().history.sinceSession(frenchDate(previous.date))}{" "}
            <strong class={change > 0 ? "up" : change < 0 ? "down" : undefined}>
              {text().history.change(change)}
            </strong>
          </p>
        )}
      </div>
      {curve.length === 1 ? (
        <SingleSession point={last} />
      ) : (
        OVERALL_COPIES.map((copy) => (
          <Chart
            name={home.overall}
            index={0}
            curve={curve}
            history={history}
            emblems={emblems}
            range={range}
            copy={copy}
          />
        ))
      )}
    </section>
  );
}

/** One card per muscle, each chart on the whole ranks its own curve passes through. */
function MuscleCharts({
  history,
  emblems,
  trends,
}: {
  history: History;
  emblems: Emblems;
  trends: Trends;
}) {
  if (history.muscles.length === 0) return null;
  const home = text().home;
  return (
    <section>
      <div class="section-head">
        <h2>{home.muscles}</h2>
        <span class="count">{history.muscles.length}</span>
      </div>
      <div class="chart-grid">
        {history.muscles.map((m, i) => {
          const last = m.curve.at(-1);
          if (last === undefined) return null;
          const top = isTop(history, last.rank);
          return (
            <details class="card chart-card">
              <summary>
                <GaugePlate
                  rank={last.rank}
                  emblem={emblems.get(last.rank)}
                  points={last.points}
                  top={top}
                  size={48}
                />
                <div>
                  <h3>{m.muscle}</h3>
                  <p class="card-rank">
                    {last.rank}{" "}
                    <span>{top ? home.topRank : home.points(last.points)}</span>
                  </p>
                </div>
              </summary>
              {m.curve.length === 1 ? (
                <SingleSession point={last} />
              ) : (
                MUSCLE_COPIES.map((copy) => (
                  <Chart
                    name={m.muscle}
                    index={i + 1}
                    curve={m.curve}
                    history={history}
                    emblems={emblems}
                    range={wholeRanksOf([m.curve], history.ladder.length)}
                    copy={copy}
                  />
                ))
              )}
              <ExerciseTrends
                lists={ofMuscle(trends.cards, m.muscle)}
                trends={trends}
                ladder={history.ladder}
                emblems={emblems}
              />
            </details>
          );
        })}
      </div>
    </section>
  );
}

type Trends = Pick<
  Extract<HistoryView, { state: "ready" }>,
  "cards" | "curves" | "sessions" | "marks" | "reference"
>;

/**
 * Under a muscle chart, its exercises as the Ranking page lists them, each with its rank,
 * the change at its last session and its last 28 days. Each opens the exercise page.
 */
function ExerciseTrends({
  lists,
  trends,
  ladder,
  emblems,
}: {
  lists: CardExercises;
  trends: Trends;
  ladder: readonly string[];
  emblems: Emblems;
}) {
  const s = text().history.trend;
  const home = text().home;
  const { curves, sessions, marks, reference } = trends;
  const curveOf = (exercise: string) => curves.get(exercise) ?? [];
  if (lists.ranked.length + lists.retired.length + lists.paused.length === 0) {
    return null;
  }
  return (
    <ul class="trends">
      {lists.ranked.map((row) => {
        const curve = curveOf(row.exercise);
        // The curve's last point, as the card above, unless the curve has none.
        const now = curve.at(-1) ?? row;
        const emblem = emblems.get(now.rank);
        const change = lastChange(
          curve,
          doneDates(sessions, row.exercise),
          ladder,
        );
        return (
          <li>
            <a class="ex-link trend" href={exercisePath(row.exercise)}>
              <span class="ex">
                <span>{row.exercise}</span>
                <span class="trend-rank">
                  <Emblem rank={now.rank} emblem={emblem} size={20} />
                  <span>{now.rank}</span>
                  {ladder.at(-1) !== now.rank && (
                    <b>
                      {now.points}
                      <span class="visually-hidden"> {home.pointsUnit}</span>
                    </b>
                  )}
                  {change !== undefined && (
                    <span
                      class={`trend-change ${change.points > 0 ? "up" : change.points < 0 ? "down" : "same"}`}
                    >
                      {s.change(change.points)}
                    </span>
                  )}
                </span>
                <small class="trend-dates">
                  {change === undefined
                    ? s.single
                    : s.sessions(
                        frenchDate(change.after.date),
                        frenchDate(change.before.date),
                      )}
                </small>
              </span>
              <Sparkline
                line={sparkline(curve, reference)}
                color={rankColor(emblem)}
              />
            </a>
          </li>
        );
      })}
      {lists.retired.map((e) => (
        <PausedTrend
          exercise={e.exercise}
          reason={exerciseLabel(e.exercise, e.muscle, marks)}
          curve={curveOf(e.exercise)}
          reference={reference}
        />
      ))}
      {lists.paused.map((e) => (
        <PausedTrend
          exercise={e.exercise}
          reason={home.outOfWindow(
            WINDOW_DAYS,
            shortDate(e.lastSetDate, reference),
          )}
          curve={curveOf(e.exercise)}
          reference={reference}
        />
      ))}
    </ul>
  );
}

/** An exercise that does not count: padlock, "Unranked", the reason, a grey curve. */
function PausedTrend({
  exercise,
  reason,
  curve,
  reference,
}: {
  exercise: string;
  reason: string;
  curve: Curve;
  reference: IsoDate;
}) {
  return (
    <li class="paused">
      <a class="ex-link trend" href={exercisePath(exercise)}>
        <span class="ex">
          <span>{exercise}</span>
          <span class="trend-rank">
            <LockedPlate size={20} />
            <span>{text().home.unrankedRow}</span>
          </span>
          <small class="trend-dates">{reason}</small>
        </span>
        <Sparkline line={sparkline(curve, reference)} color="var(--muted)" />
      </a>
    </li>
  );
}

const SPARK = { width: 120, height: 36, pad: 4 };

/** A small curve with no axis, striped at the rank edges it crosses. */
function Sparkline({ line, color }: { line: SparklineData; color: string }) {
  const { width, height, pad } = SPARK;
  const x = (v: number) => pad + v * (width - 2 * pad);
  const y = (v: number) => height - pad - v * (height - 2 * pad);
  const bounds = [0, ...line.edges, 1];
  const last = line.points.at(-1);
  return (
    <svg
      class="spark"
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      aria-hidden="true"
    >
      <rect class="spark-bg" width={width} height={height} rx="4" />
      {bounds
        .slice(1)
        .map((top, i) =>
          i % 2 === 1 ? (
            <rect
              class="spark-band"
              x="0"
              width={width}
              y={y(top)}
              height={y(bounds[i] ?? 0) - y(top)}
            />
          ) : null,
        )}
      {line.points.length > 1 && (
        <polyline
          points={line.points
            .map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`)
            .join(" ")}
          fill="none"
          stroke={color}
          stroke-width="2"
          stroke-linejoin="round"
        />
      )}
      {last !== undefined && (
        <circle cx={x(last.x)} cy={y(last.y)} r="3.5" fill={color} />
      )}
    </svg>
  );
}

/** The data of the session box, then the script that draws it, which a page loads once. */
export function ChartScript({
  data,
  id = "chart-data",
  loader = true,
}: {
  data: ChartData | CompareData;
  id?: string;
  loader?: boolean;
}) {
  return (
    <>
      <script
        type="application/json"
        id={id}
        // "<" escaped so that no "</script>" inside a name can end the block.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data).replaceAll("<", "\\u003c"),
        }}
      />
      {loader && <script type="module" src="/static/chart.js"></script>}
    </>
  );
}

/** Colour of each rank of the ladder, for the session box. */
export const ladderColors = (ladder: readonly string[], emblems: Emblems) =>
  ladder.map((rank) => rankColor(emblems.get(rank)));

/** The curves and sessions behind the charts, for the session box drawn by the script. */
export function chartData(
  history: History,
  sessions: Sessions,
  emblems: Emblems,
  /** Dates of a next session still to come: no session page, their own wording. */
  upcoming: ReadonlySet<IsoDate> = new Set(),
): ChartData {
  const future = text().history.future;
  const curves = [history.overall, ...history.muscles.map((m) => m.curve)];
  const dates = [...new Set(curves.flat().map((p) => p.date))].sort();
  const dateIndex = new Map(dates.map((date, i) => [date, i]));
  const rankIndex = new Map(history.ladder.map((rank, i) => [rank, i]));
  const muscles = history.muscles.map((m) => m.muscle);

  const exercises: [string, number][] = [];
  const exerciseIndex = new Map<string, number>();
  const indexOf = (e: Pick<SessionExercise, "exercise" | "muscle">) => {
    const known = exerciseIndex.get(e.exercise);
    if (known !== undefined) return known;
    exerciseIndex.set(e.exercise, exercises.length);
    exercises.push([e.exercise, muscles.indexOf(e.muscle)]);
    return exercises.length - 1;
  };
  const sessionList = dates.map((date) =>
    (sessions.get(date) ?? []).map((e) => [indexOf(e), e.sets] as const),
  );

  return {
    labels:
      upcoming.size === 0
        ? text().history.tip
        : { ...text().history.tip, none: future.tipNone },
    ladder: history.ladder,
    colors: ladderColors(history.ladder, emblems),
    dates: dates.map((d) =>
      upcoming.has(d) ? future.tipDate(frenchDate(d)) : frenchDate(d),
    ),
    muscles,
    exercises,
    sessions: sessionList,
    links: dates.map((d) => (upcoming.has(d) ? null : sessionPath(d))),
    curves: curves.map((curve, i) => ({
      muscle: i - 1,
      ...(i === 0 ? {} : { anchor: muscleAnchor(muscles[i - 1] ?? "") }),
      points: curve.map(
        (p) =>
          [
            dateIndex.get(p.date) ?? 0,
            rankIndex.get(p.rank) ?? 0,
            p.points,
          ] as const,
      ),
      shares: curve.map((p) =>
        (p.split ?? []).map((s) => [indexOf(s), s.points, s.cause] as const),
      ),
    })),
  };
}

// "Compare": every muscle and the overall rank on one chart, or one muscle and its
// exercises. Each view is a group of the page; the chart script shows one at a time.

/** Lines take the colours `--series-1` to `--series-8` in order, then again dashed. */
const SERIES = 8;

export const COMPARE_COPIES: readonly Copy[] = [
  { className: "only-narrow", width: 360, height: 300 },
  { className: "only-medium", width: 540, height: 320 },
  { className: "only-large", width: 740, height: 340 },
  { className: "only-wide", width: 1000, height: 360 },
];

export type ReadyView = Extract<HistoryView, { state: "ready" }>;

/** One line of a "Compare" chart. */
interface CompareSeries {
  readonly name: string;
  readonly curve: Curve;
  /** Its place in the colour list; none for the thick line in the text colour. */
  readonly series?: number;
  /** An exercise line: its page. */
  readonly href?: string;
  /** A muscle line of "Muscles": the group of that muscle. */
  readonly group?: number;
  /** An exercise no longer in the window. */
  readonly paused?: boolean;
}

export interface CompareGroup {
  /** None for "Muscles". */
  readonly muscle?: string;
  /** The exercises of the muscle, in row order: lines 0 to n − 1 of the group. */
  readonly rows: readonly {
    readonly exercise: string;
    readonly paused: boolean;
  }[];
  /** In drawing order, the thick line last so it stays on top. */
  readonly lines: readonly CompareSeries[];
}

/** "Muscles" first, then one group per muscle in page order. */
export function compareGroups(view: ReadyView): CompareGroup[] {
  const { history, curves, cards } = view;
  const all: CompareGroup = {
    rows: [],
    lines: [
      ...history.muscles.map((m, i) => ({
        name: m.muscle,
        curve: m.curve,
        series: i,
        group: i + 1,
      })),
      { name: text().home.overall, curve: history.overall },
    ],
  };
  return [
    all,
    ...history.muscles.map((m) => {
      const lists = ofMuscle(cards, m.muscle);
      // Exercises no longer in the window keep their line, as "Unranked" rows.
      const rows = [
        ...lists.ranked.map((e) => ({ exercise: e.exercise, paused: false })),
        ...lists.paused.map((e) => ({ exercise: e.exercise, paused: true })),
      ]
        .filter((r) => (curves.get(r.exercise) ?? []).length > 0)
        .sort((a, b) => compareFrench(a.exercise, b.exercise));
      return {
        muscle: m.muscle,
        rows,
        lines: [
          ...rows.map((r, i) => ({
            name: r.exercise,
            curve: curves.get(r.exercise) ?? [],
            series: i,
            href: exercisePath(r.exercise),
            paused: r.paused,
          })),
          { name: m.muscle, curve: m.curve },
        ],
      };
    }),
  ];
}

/** The class and colour of a line, its key and its row. */
export function seriesLook(series: number | undefined): {
  class: string;
  style: string | undefined;
} {
  if (series === undefined) return { class: "strong", style: undefined };
  return {
    class: series >= SERIES ? "dashed" : "",
    style: `--series:var(--series-${String((series % SERIES) + 1)})`,
  };
}

const classes = (...names: string[]) => names.filter((n) => n !== "").join(" ");

/** "Silver 2 · 23 pts", or the rank alone at the top of the scale. */
const sideRank = (history: History, p: CurvePoint) =>
  isTop(history, p.rank) ? p.rank : text().home.sideRank(p.rank, p.points);

const compareHref = (muscle: string | undefined) =>
  muscle === undefined
    ? "/history?view=compare"
    : `/history?view=compare&muscle=${encodeURIComponent(muscle)}`;

function ComparePane({
  view,
  muscle,
}: {
  view: ReadyView;
  muscle: string | undefined;
}) {
  const groups = compareGroups(view);
  const found = groups.findIndex(
    (g) => g.muscle !== undefined && g.muscle === muscle,
  );
  const picked = Math.max(0, found);
  return (
    <section class="panel compare">
      <nav class="compare-picks" aria-label={text().history.compare.pane}>
        {groups.map((g, i) => (
          <a
            href={compareHref(g.muscle)}
            data-group={i}
            aria-current={i === picked ? "true" : undefined}
          >
            {g.muscle ?? text().home.muscles}
          </a>
        ))}
      </nav>
      {groups.map((g, i) => (
        <div class="compare-group" data-group={i} hidden={i !== picked}>
          {COMPARE_COPIES.map((copy) => (
            <CompareChart
              group={g}
              index={i}
              history={view.history}
              emblems={view.emblems}
              copy={copy}
            />
          ))}
          {g.muscle === undefined ? (
            <CompareKey group={g} history={view.history} order="strong-first" />
          ) : (
            <>
              <CompareKey
                group={g}
                history={view.history}
                order="strong-only"
              />
              {g.rows.length > 0 && <CompareRows group={g} view={view} />}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

export function CompareChart({
  group,
  index,
  data,
  history,
  emblems,
  copy,
}: {
  group: CompareGroup;
  /** Position of the group in the data the script reads. */
  index: number;
  /** Id of that data, when the page holds more than one. */
  data?: string;
  history: History;
  emblems: Emblems;
  copy: Copy;
}) {
  const s = text().history.compare;
  const range = wholeRanksOf(
    group.lines.map((l) => l.curve),
    history.ladder.length,
  );
  const { x, y } = plotScale(history, range, copy);
  const now = group.lines.at(-1)?.curve.at(-1);
  return (
    <svg
      class={`chart compare-chart ${copy.className}`}
      viewBox={`0 0 ${String(copy.width)} ${String(copy.height)}`}
      data-compare={index}
      data-chart={data}
      role="img"
      aria-label={
        group.muscle === undefined ? s.chartAll : s.chartMuscle(group.muscle)
      }
    >
      <Grid
        history={history}
        emblems={emblems}
        range={range}
        copy={copy}
        current={now === undefined ? -1 : history.ladder.indexOf(now.rank)}
      />
      {group.lines.map((line, i) => {
        const look = seriesLook(line.series);
        const last = line.curve.at(-1);
        return (
          <>
            <path
              class={classes("compare-line", look.class)}
              d={line.curve
                .map(
                  (p, j) =>
                    `${j === 0 ? "M" : "L"}${String(x(p.day))} ${String(y(p.height))}`,
                )
                .join(" ")}
              style={look.style}
              data-line={i}
            />
            {last !== undefined && (
              <circle
                class={classes("compare-end", look.class)}
                cx={x(last.day)}
                cy={y(last.height)}
                r={line.series === undefined ? 5 : 3.5}
                style={look.style}
                data-line={i}
              />
            )}
          </>
        );
      })}
    </svg>
  );
}

/** The key under the chart: every line, the thick one first, or the thick one alone. */
export function CompareKey({
  group,
  history,
  order,
}: {
  group: CompareGroup;
  history: History;
  order: "strong-first" | "strong-only";
}) {
  const strong = group.lines.length - 1;
  const shown =
    order === "strong-only"
      ? [strong]
      : [strong, ...group.lines.slice(0, -1).map((_, i) => i)];
  return (
    <ul class="compare-key">
      {shown.map((i) => {
        const line = group.lines[i];
        if (line === undefined) return null;
        const look = seriesLook(line.series);
        const last = line.curve.at(-1);
        return (
          <li
            class={look.class === "strong" ? "strong" : undefined}
            data-line={i}
          >
            <span
              class={classes("compare-swatch", look.class)}
              style={look.style}
            ></span>
            <span class="compare-name">{line.name}</span>
            {last !== undefined && (
              <span class="compare-rank">
                {line.paused === true
                  ? text().home.unrankedRow
                  : sideRank(history, last)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A muscle's exercises under its chart, each in the colour of its line. */
function CompareRows({
  group,
  view,
}: {
  group: CompareGroup;
  view: ReadyView;
}) {
  const s = text().history;
  const home = text().home;
  const ladder = view.history.ladder;
  return (
    <>
      <p class="hint compare-hint">
        <span class="by-mouse">{s.compare.hint.mouse}</span>
        <span class="by-touch">{s.compare.hint.touch}</span>
      </p>
      <ul class="trends compare-rows">
        {group.rows.map((row, i) => {
          const look = seriesLook(group.lines[i]?.series);
          const swatch = (
            <span
              class={classes("compare-swatch", look.class)}
              style={look.style}
            ></span>
          );
          if (row.paused) {
            return (
              <li class="paused" data-line={i}>
                <a
                  class="ex-link trend compare-row"
                  href={exercisePath(row.exercise)}
                >
                  {swatch}
                  <span class="ex">
                    <span>{row.exercise}</span>
                    <span class="trend-rank">
                      <LockedPlate size={20} />
                      <span>{home.unrankedRow}</span>
                    </span>
                  </span>
                </a>
              </li>
            );
          }
          const curve = view.curves.get(row.exercise) ?? [];
          const now = curve.at(-1);
          if (now === undefined) return null;
          const change = lastChange(
            curve,
            doneDates(view.sessions, row.exercise),
            ladder,
          );
          return (
            <li data-line={i}>
              <a
                class="ex-link trend compare-row"
                href={exercisePath(row.exercise)}
              >
                {swatch}
                <span class="ex">
                  <span>{row.exercise}</span>
                  <span class="trend-rank">
                    <Emblem
                      rank={now.rank}
                      emblem={view.emblems.get(now.rank)}
                      size={20}
                    />
                    <span>{now.rank}</span>
                    {ladder.at(-1) !== now.rank && (
                      <b>
                        {now.points}
                        <span class="visually-hidden"> {home.pointsUnit}</span>
                      </b>
                    )}
                    {change !== undefined && (
                      <span
                        class={`trend-change ${change.points > 0 ? "up" : change.points < 0 ? "down" : "same"}`}
                      >
                        {s.compare.since(
                          change.points === 0
                            ? s.tip.same
                            : s.trend.change(change.points),
                          frenchDate(change.before.date).slice(0, 5),
                        )}
                      </span>
                    )}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The lines of each "Compare" group, for the box the chart script draws. */
export function compareData(
  history: History,
  groups: readonly CompareGroup[],
): CompareData {
  const dates = [
    ...new Set(
      groups.flatMap((g) => g.lines.flatMap((l) => l.curve.map((p) => p.date))),
    ),
  ].sort();
  const dateIndex = new Map(dates.map((date, i) => [date, i]));
  const rankIndex = new Map(history.ladder.map((rank, i) => [rank, i]));
  return {
    ladder: history.ladder,
    dates: dates.map(frenchDate),
    score: text().history.compare.score,
    open: text().history.compare.open,
    groups: groups.map((g) =>
      g.lines.map((l): CompareLine => ({
        name: l.name,
        ...(l.href === undefined ? {} : { href: l.href }),
        ...(l.group === undefined ? {} : { group: l.group }),
        points: l.curve.map(
          (p) =>
            [
              dateIndex.get(p.date) ?? 0,
              rankIndex.get(p.rank) ?? 0,
              p.points,
            ] as const,
        ),
      })),
    ),
  };
}
