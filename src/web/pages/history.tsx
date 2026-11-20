import type { IsoDate } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import { kgText } from "../bodyweight-form.ts";
import type { ChartData } from "../chart-data.ts";
import type { WeightGap } from "../current-ranks.ts";
import {
  dateOf,
  frenchDate,
  pointsChange,
  type Curve,
  type CurvePoint,
  type History,
  type SessionExercise,
} from "../history.ts";
import { muscleAnchor, sessionPath } from "../sessions.ts";
import { strings } from "../strings.ts";
import { Emblem, GaugePlate, rankColor, rankStyle } from "./emblem.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** What the history page can show: the charts, or why there are none. */
export type HistoryView =
  | {
      readonly state: "ready";
      readonly history: History;
      readonly sessions: Sessions;
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** Set when the current ranks use a later weight than the chart's last point. */
      readonly gap?: WeightGap | undefined;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

type Emblems = ReadonlyMap<string, RankEmblem>;
type Sessions = ReadonlyMap<IsoDate, readonly SessionExercise[]>;

/** One copy of a chart, and the class that tells which window widths show it. */
interface Copy {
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

/** Exactly the whole ranks the curve passes through, each from 0 to 100 points. */
export function wholeRanksOf(curve: Curve, rungs: number): Range {
  const heights = curve.map((p) => p.height);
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

export function Chart({
  name,
  index,
  data,
  curve,
  history,
  emblems,
  range,
  copy,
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
}) {
  const s = strings.history;
  const { width, height } = copy;
  const { low, high } = range;
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const bandHeight = plotHeight / (high - low);
  // A single rank reads in points: marks on the axis, the rank name inside the band.
  const single = high - low === 1;
  const step = Math.ceil(LABEL_SPACE / bandHeight);
  const span = Math.max(1, history.lastDay - history.firstDay);
  const x = (day: number) =>
    round(LEFT + ((day - history.firstDay) / span) * plotWidth);
  const y = (h: number) =>
    round(TOP + ((high - h) / (high - low)) * plotHeight);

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

  const first = curve[0];
  const last = curve.at(-1);
  const text = (p: CurvePoint) => strings.home.rank(p.rank, p.points);
  const label =
    first === undefined || last === undefined
      ? name
      : curve.length === 1
        ? s.singleLabel(name, text(first))
        : s.chartLabel(name, curve.length, text(first), text(last));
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
  return <p class="single">{strings.history.single(frenchDate(point.date))}</p>;
}

/** "79 / 100 Points", or "Rang maximal" at the top of the scale. */
function score(history: History, p: CurvePoint) {
  return isTop(history, p.rank)
    ? strings.home.topRank
    : `${String(p.points)}${strings.home.outOf}`;
}

export function HistoryPage({ view }: { view: HistoryView }) {
  const s = strings.history;
  const home = strings.home;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="history">
      <h1>{s.title}</h1>
      {view.state !== "ready" && <MissingData state={view.state} />}
      {view.state === "ready" &&
        (view.history.overall.length === 0 ? (
          <p>{home.noRanked}</p>
        ) : (
          <>
            <OverallPanel history={view.history} emblems={view.emblems} />
            <GapNote gap={view.gap} />
            <MuscleCharts history={view.history} emblems={view.emblems} />
            <ChartScript
              data={chartData(view.history, view.sessions, view.emblems)}
            />
          </>
        ))}
    </Layout>
  );
}

/** Under a chart: the weight of its last point, and the later one the current ranks use. */
export function GapNote({ gap }: { gap: WeightGap | undefined }) {
  if (gap === undefined) return null;
  return (
    <p class="hint gap-note">
      {strings.history.weightGap(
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
  const home = strings.home;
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
            {strings.history.since(frenchDate(first.date))}{" "}
            <strong>{`${first.rank} → ${last.rank}`}</strong>
          </p>
        )}
        {previous !== undefined && change !== undefined && (
          <p class="since">
            {strings.history.sinceSession(frenchDate(previous.date))}{" "}
            <strong class={change > 0 ? "up" : change < 0 ? "down" : undefined}>
              {strings.history.change(change)}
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
}: {
  history: History;
  emblems: Emblems;
}) {
  if (history.muscles.length === 0) return null;
  const home = strings.home;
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
                    range={wholeRanksOf(m.curve, history.ladder.length)}
                    copy={copy}
                  />
                ))
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}

/** The data of the session box, then the script that draws it, which a page loads once. */
export function ChartScript({
  data,
  id = "chart-data",
  loader = true,
}: {
  data: ChartData;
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
function chartData(
  history: History,
  sessions: Sessions,
  emblems: Emblems,
): ChartData {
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
    labels: strings.history.tip,
    ladder: history.ladder,
    colors: ladderColors(history.ladder, emblems),
    dates: dates.map(frenchDate),
    muscles,
    exercises,
    sessions: sessionList,
    links: dates.map(sessionPath),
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
