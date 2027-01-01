import type { RankEmblem } from "../../reference/types.ts";
import { valueAxis } from "../history.ts";
import type { NeededTipData } from "../chart-data.ts";
import type { NeededChart as NeededData, NeededRank } from "../needed.ts";
import { rankColor, rankStyle } from "./emblem.tsx";
import { shortMeasureText } from "./exercise.tsx";
import { EndPoint, OVERALL_COPIES } from "./history.tsx";
import { text } from "../language.ts";

// Same left and right margins as the other charts of the page, so they line up.
const LEFT = 78;
const RIGHT = 14;
const TOP = 10;
/** Room for the ticks and up to two rows of labels. */
const BOTTOM = 44;
/** Width of one uppercase letter of a label, at the size the chart draws it. */
const LETTER = 6.6;
const round = (n: number) => Math.round(n * 10) / 10;
/** Id of the data the chart script reads for the box of each column. */
const NEEDED_DATA = "needed-data";

/** A run of ranks under one label: a family, or a rank without one. */
interface Group {
  readonly label: string;
  readonly from: number;
  readonly to: number;
}

function groupsOf(ranks: readonly NeededRank[]): Group[] {
  const groups: Group[] = [];
  for (const [i, r] of ranks.entries()) {
    const last = groups.at(-1);
    if (r.family !== null && last?.label === r.family && last.to === i) {
      groups[groups.length - 1] = { ...last, to: i + 1 };
    } else {
      groups.push({ label: r.family ?? r.rank, from: i, to: i + 1 });
    }
  }
  return groups;
}

function Copy({
  name,
  chart,
  emblems,
  copy,
  data,
  press,
}: {
  name: string;
  chart: NeededData;
  emblems: ReadonlyMap<string, RankEmblem>;
  data: string;
  copy: (typeof OVERALL_COPIES)[number];
  press: string | undefined;
}) {
  const { measure, ranks, points, current } = chart;
  const width = copy.width;
  const height = copy.height + 20;
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const bottom = TOP + plotHeight;
  const column = plotWidth / ranks.length;
  const { low, high, step } = valueAxis(
    [...points.map((p) => p.value), ...(current ? [current.value] : [])],
    measure,
  );
  const x = (at: number) => round(LEFT + at * column);
  const y = (value: number) =>
    round(TOP + ((high - value) / (high - low)) * plotHeight);
  const grid = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  const line = points.map((p) => ({ x: x(p.x), y: y(p.value) }));
  const path = line
    .map((p, i) => `${i === 0 ? "M" : "L"}${String(p.x)} ${String(p.y)}`)
    .join(" ");
  const first = line[0];
  const end = line.at(-1);
  // Height of the current performance, marked by a dashed line from the axis.
  const level = current === undefined ? undefined : y(current.value);

  const groups = groupsOf(ranks);
  const halfOf = (g: Group) => (g.label.length * LETTER) / 2;
  // Centred under its ranks, moved in when it would cross an edge of the chart.
  const labelX = (g: Group) => {
    const centre = LEFT + ((g.from + g.to) / 2) * column;
    const half = halfOf(g);
    return round(Math.min(Math.max(centre, LEFT + half), width - 2 - half));
  };
  // Labels alternate between two rows when two neighbours would touch on one.
  const staggered = groups.some((g, i) => {
    const after = groups[i + 1];
    return (
      after !== undefined &&
      labelX(g) + halfOf(g) + 6 > labelX(after) - halfOf(after)
    );
  });
  const top = ranks.at(-1);
  const highest = top?.value ?? points.at(-1)?.value;

  return (
    <svg
      class={`chart needed-chart ${copy.className}`}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      data-needed={data}
      data-press={press}
      data-plot={`${String(LEFT)} ${String(column)} ${String(TOP)} ${String(bottom)}`}
      role="img"
      aria-label={text().exercise.neededLabel(
        name,
        ranks[0]?.rank ?? "",
        top?.rank ?? "",
        highest === undefined ? "" : shortMeasureText(measure, highest),
      )}
    >
      {current !== undefined && (
        <rect
          class="current"
          x={x(current.index)}
          y={TOP}
          width={round(column)}
          height={plotHeight}
          style={rankStyle(emblems.get(current.rank))}
        />
      )}
      {/* An axis value too close to the current one would overlap it. */}
      {grid
        .filter(
          (value) => level === undefined || Math.abs(y(value) - level) >= 14,
        )
        .map((value) => (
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
      {/* A short tick between divisions, a longer one between families. */}
      {Array.from({ length: ranks.length + 1 }, (_, i) => {
        const edge = groups.some((g) => g.from === i || g.to === i);
        return (
          <line
            class="tick"
            x1={x(i)}
            x2={x(i)}
            y1={bottom}
            y2={bottom + (edge ? 9 : 4)}
          />
        );
      })}
      {groups.map((g, i) => (
        <text
          class="family-label"
          x={labelX(g)}
          y={staggered && i % 2 === 1 ? height - 4 : bottom + 21}
          text-anchor="middle"
        >
          {g.label}
        </text>
      ))}
      {first !== undefined && end !== undefined && (
        <>
          <path
            class="area"
            d={`${path} L${String(end.x)} ${String(y(low))} L${String(first.x)} ${String(y(low))} Z`}
          />
          <path class="line" d={path} />
        </>
      )}
      {current !== undefined && level !== undefined && (
        <>
          <line
            class="level"
            x1={LEFT}
            x2={x(current.x)}
            y1={level}
            y2={level}
            style={`stroke:${rankColor(emblems.get(current.rank))}`}
          />
          <text
            class="end-label"
            x={LEFT - 8}
            y={level}
            text-anchor="end"
            dominant-baseline="middle"
          >
            {shortMeasureText(measure, current.value)}
          </text>
        </>
      )}
      {current !== undefined && (
        <EndPoint
          x={x(current.x)}
          y={y(current.value)}
          line={line}
          bottom={bottom}
          text={text().exercise.neededRank(
            current.rank,
            current.index === ranks.length - 1 ? undefined : current.points,
          )}
          color={rankColor(emblems.get(current.rank))}
        />
      )}
    </svg>
  );
}

/** The box of each column, written here so the script only places it. */
function tipData(
  chart: NeededData,
  emblems: ReadonlyMap<string, RankEmblem>,
  press: boolean,
): NeededTipData {
  const s = text().exercise;
  const measureText = (value: number) => shortMeasureText(chart.measure, value);
  return {
    columns: chart.ranks.map((r) => ({
      rank: r.rank,
      color: rankColor(emblems.get(r.rank)),
      ...(r.shown === null
        ? {}
        : { start: s.neededFrom(measureText(r.shown)) }),
      ...(r.toGo === undefined
        ? {}
        : {
            gap:
              r.toGo === null
                ? { text: s.reached, up: false }
                : { text: s.toGo(measureText(r.toGo)), up: true },
          }),
    })),
    current: chart.current?.index ?? 0,
    ...(press ? { press: text().calculator.pressTier } : {}),
  };
}

/**
 * The performance each rank needs, below the sessions of an exercise and in the
 * calculator. `script: false` leaves the chart script to the page, which the calculator
 * loads once because its live script replaces this section. With `press`, a column
 * presses the button of its rank, as a row of the calculator's tiers does.
 */
export function NeededSection({
  name,
  chart,
  emblems,
  script = true,
  press,
}: {
  name: string;
  chart: NeededData;
  emblems: ReadonlyMap<string, RankEmblem>;
  script?: boolean;
  /** Start of the ids of the buttons a column presses, followed by its index. */
  press?: string;
}) {
  return (
    <section>
      <div class="section-head">
        <h2>{text().exercise.needed}</h2>
      </div>
      <div class="panel needed">
        <NeededCharts
          name={name}
          chart={chart}
          emblems={emblems}
          press={press}
        />
      </div>
      {/* The charts above leave the script to this section. */}
      {script && <script type="module" src="/static/chart.js"></script>}
    </section>
  );
}

/** The chart in each of its widths, the next rank to reach, and the data of the boxes. */
export function NeededCharts({
  name,
  chart,
  emblems,
  copies = OVERALL_COPIES,
  data = NEEDED_DATA,
  press,
}: {
  name: string;
  chart: NeededData;
  emblems: ReadonlyMap<string, RankEmblem>;
  copies?: typeof OVERALL_COPIES;
  /** Id of the data, when the page holds more than one such chart. */
  data?: string;
  press?: string | undefined;
}) {
  const s = text().exercise;
  const { next, current } = chart;
  const atTop =
    current !== undefined && current.index === chart.ranks.length - 1;
  return (
    <>
      {copies.map((copy) => (
        <Copy
          name={name}
          chart={chart}
          emblems={emblems}
          copy={copy}
          data={data}
          press={press}
        />
      ))}
      {next !== undefined && (
        <p class="next-rank">
          {s.nextRank(next.rank, shortMeasureText(chart.measure, next.value))}
        </p>
      )}
      {atTop && <p class="next-rank">{text().home.topRank}</p>}
      <script
        type="application/json"
        id={data}
        // "<" escaped so that no "</script>" inside a name can end the block.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            tipData(chart, emblems, press !== undefined),
          ).replaceAll("<", "\\u003c"),
        }}
      />
    </>
  );
}
