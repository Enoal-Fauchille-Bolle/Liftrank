import { dateOf, frenchDate, type Curve, type History } from "../history.ts";
import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

/** What the history page can show: the charts, or why there are none. */
export type HistoryView =
  | { readonly state: "ready"; readonly history: History }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

// The chart is drawn in a small box that the page scales, so text stays near 11 px on a phone.
const WIDTH = 360;
// The overall chart also comes in a wide box, shown instead on large screens (see style.ts).
const WIDE_WIDTH = 1000;
const LEFT = 72;
const RIGHT = 10;
const TOP = 8;
const BOTTOM = 22;
/** Smallest band height that still fits a label. */
const LABEL_SPACE = 14;

const round = (n: number) => Math.round(n * 10) / 10;

/** The rungs a chart shows, as ladder indexes: `low` included, `high` excluded. */
interface Range {
  readonly low: number;
  readonly high: number;
}

/** Only the ranks reached, plus one above and one below, so the lines fill the chart. */
function rangeOf(curves: readonly Curve[], rungs: number): Range {
  const heights = curves.flatMap((curve) => curve.map((p) => p.height));
  const low = Math.max(0, Math.floor(Math.min(...heights)) - 1);
  const high = Math.min(
    rungs,
    Math.max(low + 3, Math.floor(Math.max(...heights)) + 2),
  );
  return { low, high };
}

function Chart({
  name,
  curve,
  history,
  height,
  range,
  width = WIDTH,
  variant,
}: {
  name: string;
  curve: Curve;
  history: History;
  height: number;
  range: Range;
  width?: number;
  /** Which screens show this copy, when the chart comes in two. */
  variant?: "narrow" | "wide";
}) {
  const s = strings.history;
  const { low, high } = range;
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const bandHeight = plotHeight / (high - low);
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
  const text = (p: NonNullable<typeof first>) =>
    strings.home.rank(p.rank, p.points);
  const label =
    first === undefined || last === undefined
      ? name
      : curve.length === 1
        ? s.singleLabel(name, text(first))
        : s.chartLabel(name, curve.length, text(first), text(last));

  return (
    <svg
      class={variant === undefined ? "chart" : `chart only-${variant}`}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      role="img"
      aria-label={label}
    >
      {bands.map((i) => (
        <>
          {i % 2 === 1 && (
            <rect
              class="band"
              x={LEFT}
              y={y(i + 1)}
              width={plotWidth}
              height={round(bandHeight)}
            />
          )}
          {(i - low) % step === 0 && (
            <text
              class="axis"
              x={LEFT - 6}
              y={y(i + 0.5)}
              text-anchor="end"
              dominant-baseline="middle"
            >
              {history.ladder[i]}
            </text>
          )}
        </>
      ))}
      <line class="grid" x1={LEFT} x2={width - RIGHT} y1={y(low)} y2={y(low)} />
      {ticks.map((tick) => (
        <text
          class="axis"
          x={x(tick.day)}
          y={height - 6}
          text-anchor={tick.anchor}
        >
          {frenchDate(dateOf(tick.day))}
        </text>
      ))}
      {curve.length > 1 && (
        <path
          class="line"
          d={curve
            .map(
              (p, i) =>
                `${i === 0 ? "M" : "L"}${String(x(p.day))} ${String(y(p.height))}`,
            )
            .join(" ")}
        />
      )}
      {last !== undefined && (
        <circle class="end" cx={x(last.day)} cy={y(last.height)} r="3.5" />
      )}
    </svg>
  );
}

export function HistoryPage({ view }: { view: HistoryView }) {
  const s = strings.history;
  const home = strings.home;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} wide nav="history">
      <h1>{s.title}</h1>
      {view.state === "no-reference" && <p class="muted">{home.noReference}</p>}
      {view.state === "no-sets" && <p class="muted">{home.noSets}</p>}
      {view.state === "ready" &&
        (view.history.overall.length === 0 ? (
          <p>{home.noRanked}</p>
        ) : (
          <>
            <h2>{home.overall}</h2>
            <OverallChart history={view.history} />
            <MuscleCharts history={view.history} />
          </>
        ))}
    </Layout>
  );
}

/**
 * The overall chart twice: the narrow copy for phones and tablets, the wide one for
 * large screens. Stretching the narrow box instead would blow its text up to ~37 px.
 */
function OverallChart({ history }: { history: History }) {
  const props = {
    name: strings.home.overall,
    curve: history.overall,
    history,
    range: rangeOf([history.overall], history.ladder.length),
  };
  return (
    <>
      <Chart {...props} height={200} variant="narrow" />
      <Chart {...props} height={260} width={WIDE_WIDTH} variant="wide" />
    </>
  );
}

/** One chart per muscle, all on the same rungs so their slopes compare. */
function MuscleCharts({ history }: { history: History }) {
  if (history.muscles.length === 0) return null;
  const range = rangeOf(
    history.muscles.map((m) => m.curve),
    history.ladder.length,
  );
  return (
    <>
      <h2>{strings.home.muscles}</h2>
      <div class="charts">
        {history.muscles.map((m) => (
          <section>
            <h3>{m.muscle}</h3>
            <Chart
              name={m.muscle}
              curve={m.curve}
              history={history}
              height={130}
              range={range}
            />
          </section>
        ))}
      </div>
    </>
  );
}
