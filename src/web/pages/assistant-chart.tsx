// The charts of an answer. The AI gives the kind, the exercise or muscle and the period;
// they are drawn here from the same figures and with the same parts as the other pages.
import type { JSX } from "hono/jsx/jsx-runtime";
import type { ChartAsk } from "../../db/conversations.ts";
import type { IsoDate } from "../../ranking/index.ts";
import type { ChartChange } from "../chart-data.ts";
import {
  pointsChange,
  type Curve,
  type CurvePoint,
  type History,
} from "../history.ts";
import { text } from "../language.ts";
import {
  exerciseChartData,
  PerformanceChart,
  performanceChartData,
  type ExerciseView,
} from "./exercise.tsx";
import {
  Chart,
  chartData,
  ChartScript,
  COMPARE_COPIES,
  CompareChart,
  compareData,
  compareGroups,
  CompareKey,
  GapNote,
  OVERALL_COPIES,
  rangeOf,
  type Copy,
  type HistoryView,
} from "./history.tsx";
import { NeededCharts } from "./needed.tsx";

/** What the charts are drawn from: what the pages show. */
export interface ChartSources {
  readonly history: () => HistoryView;
  /** Undefined for a name the catalog does not hold. */
  readonly exercise: (name: string) => ExerciseView | undefined;
}

/**
 * Why a chart cannot be drawn: nothing to rank or no such exercise, fewer than two
 * sessions to join, or an exercise without a complete standard.
 */
export type ChartMissing = "data" | "sessions" | "standard";

interface Drawing {
  readonly title: string;
  /** `data` is the id of what the chart script reads. */
  readonly draw: (data: string) => JSX.Element;
}

/** The answers are never as wide as the widest copy. */
const fitting = (copies: readonly Copy[]) =>
  copies.filter(({ className }) => className !== "only-wide");
const COPIES = fitting(OVERALL_COPIES);

const inPeriod =
  ({ from, to }: ChartAsk) =>
  ({ date }: { readonly date: IsoDate }) =>
    (from === undefined || date >= from) && (to === undefined || date <= to);

/** The change of a point, as the chart script writes it for the points it can compare. */
function rankChange(
  ladder: readonly string[],
  before: CurvePoint,
  point: CurvePoint,
): ChartChange {
  const tip = text().history.tip;
  const change = pointsChange(ladder, before, point);
  const rungs = ladder.indexOf(point.rank) - ladder.indexOf(before.rank);
  if (rungs === 0 && change === 0) return { text: tip.same, trend: "same" };
  const up = rungs > 0 || (rungs === 0 && change > 0);
  const label =
    rungs === 0 ? (up ? tip.gain : tip.loss) : up ? tip.rankUp : tip.rankDown;
  return {
    text: label.replace("{n}", String(up ? change : -change)),
    trend: up ? "up" : "down",
  };
}

/** The first point of a cut curve still has a session before it. */
function firstChange(ladder: readonly string[], whole: Curve, cut: Curve) {
  const first = cut[0];
  const before = first && whole[whole.indexOf(first) - 1];
  return first === undefined || before === undefined
    ? {}
    : { changes: [rankChange(ladder, before, first)] };
}

function rankDrawing(
  ask: ChartAsk,
  sources: ChartSources,
): Drawing | ChartMissing {
  const { exercise, muscle } = ask;
  const view =
    exercise === undefined ? sources.history() : sources.exercise(exercise);
  if (view?.state !== "ready") return "data";
  const whole =
    "history" in view
      ? muscle === undefined
        ? view.history.overall
        : view.history.muscles.find((m) => m.muscle === muscle)?.curve
      : view.curve;
  const curve = (whole ?? []).filter(inPeriod(ask));
  const first = curve[0];
  const last = curve.at(-1);
  if (whole === undefined || first === undefined || last === undefined) {
    return "sessions";
  }
  if (curve.length < 2) return "sessions";
  const ladder = "history" in view ? view.history.ladder : view.ladder;
  // The chart spans the sessions shown, on the rungs they reached.
  const history: History = {
    ladder,
    firstDay: first.day,
    lastDay: last.day,
    overall: muscle === undefined ? curve : [],
    muscles: muscle === undefined ? [] : [{ muscle, curve }],
  };
  const { emblems } = view;
  const name = exercise ?? muscle;
  return {
    title: text().assistant.chart.rank(name),
    draw: (data) => (
      <>
        {COPIES.map((copy) => (
          <Chart
            name={name ?? text().home.overall}
            index={muscle === undefined ? 0 : 1}
            data={data}
            curve={curve}
            history={history}
            emblems={emblems}
            range={rangeOf([curve], ladder.length)}
            copy={copy}
          />
        ))}
        {last === whole.at(-1) && <GapNote gap={view.gap} />}
        <ChartScript
          id={data}
          loader={false}
          data={{
            ...("history" in view
              ? chartData(history, view.sessions, emblems)
              : exerciseChartData(curve, ladder, view.sessions, emblems)),
            ...firstChange(ladder, whole, curve),
          }}
        />
      </>
    ),
  };
}

function compareDrawing(
  ask: ChartAsk,
  sources: ChartSources,
): Drawing | ChartMissing {
  const view = sources.history();
  if (view.state !== "ready") return "data";
  const { muscle } = ask;
  const found = compareGroups(view).find((g) => g.muscle === muscle);
  const lines = (found?.lines ?? [])
    .map(({ name, curve, series, href, paused }) => ({
      name,
      curve: curve.filter(inPeriod(ask)),
      ...(series === undefined ? {} : { series }),
      ...(href === undefined ? {} : { href }),
      ...(paused === undefined ? {} : { paused }),
    }))
    .filter(({ curve }) => curve.length > 0);
  const strong = lines.at(-1);
  if (strong === undefined || strong.series !== undefined) return "sessions";
  if (strong.curve.length < 2) return "sessions";
  const days = lines.flatMap(({ curve }) => curve.map(({ day }) => day));
  const history: History = {
    ...view.history,
    firstDay: Math.min(...days),
    lastDay: Math.max(...days),
  };
  const group = {
    ...(muscle === undefined ? {} : { muscle }),
    rows: [],
    lines,
  };
  const s = text().history.compare;
  return {
    title: muscle === undefined ? s.chartAll : s.chartMuscle(muscle),
    draw: (data) => (
      <div class="compare-group">
        {fitting(COMPARE_COPIES).map((copy) => (
          <CompareChart
            group={group}
            index={0}
            data={data}
            history={history}
            emblems={view.emblems}
            copy={copy}
          />
        ))}
        <CompareKey group={group} history={history} order="strong-first" />
        <ChartScript
          id={data}
          loader={false}
          data={compareData(history, [group])}
        />
      </div>
    ),
  };
}

function exerciseDrawing(
  ask: ChartAsk,
  sources: ChartSources,
): Drawing | ChartMissing {
  const name = ask.exercise ?? "";
  const view = sources.exercise(name);
  if (view?.state !== "ready") return "data";
  const { emblems, needed, performance, sessions } = view;
  const s = text().assistant.chart;
  if (ask.kind === "needs") {
    if (needed === undefined) return "standard";
    return {
      title: s.needs(name),
      draw: (data) => (
        <NeededCharts
          name={name}
          chart={needed}
          emblems={emblems}
          copies={COPIES}
          data={data}
        />
      ),
    };
  }
  const { measure } = view.exercise;
  const points = performance.filter(inPeriod(ask));
  const first = points[0];
  if (measure === null || first === undefined || points.length < 2) {
    return "sessions";
  }
  const before = performance[performance.indexOf(first) - 1];
  return {
    title: s.performance(name),
    draw: (data) => (
      <>
        {COPIES.map((copy) => (
          <PerformanceChart
            name={name}
            measure={measure}
            points={points}
            data={data}
            copy={copy}
          />
        ))}
        <ChartScript
          id={data}
          loader={false}
          data={performanceChartData(
            points,
            measure,
            sessions,
            emblems,
            before,
          )}
        />
      </>
    ),
  };
}

function drawing(ask: ChartAsk, sources: ChartSources): Drawing | ChartMissing {
  switch (ask.kind) {
    case "rank":
      return rankDrawing(ask, sources);
    case "compare":
      return compareDrawing(ask, sources);
    case "performance":
    case "needs":
      return exerciseDrawing(ask, sources);
  }
}

export function chartMissing(
  ask: ChartAsk,
  sources: ChartSources,
): ChartMissing | undefined {
  const found = drawing(ask, sources);
  return typeof found === "string" ? found : undefined;
}

/** A chart of an answer, or a line in its place once its data is gone. */
export function AnswerChart({
  ask,
  id,
  sources,
}: {
  ask: ChartAsk;
  /** Alone on the page, and told apart by the script while the answer is written. */
  id: string;
  sources: ChartSources;
}) {
  const found = drawing(ask, sources);
  if (typeof found === "string") {
    return (
      <p class="chat-note" id={id}>
        {text().assistant.chart.gone}
      </p>
    );
  }
  return (
    <figure class="panel chat-chart" id={id}>
      <figcaption class="eyebrow">{found.title}</figcaption>
      {found.draw(`${id}-data`)}
    </figure>
  );
}
