// A box with the details of the session nearest the pointer or finger on each chart of
// the history and exercise pages, and of the rank column under it on the chart of what
// each rank needs. On the history page, a click, a second tap or Enter opens the page of
// that session. The charts read fine without it.
import type {
  ChartCurve,
  ChartData,
  NeededTipData,
  ShareCause,
  TipLabels,
} from "../chart-data.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Exercises listed in the box before "+ n autres". */
const MAX_LINES = 6;
/** Gap in pixels between the point and the box, and between the box and the screen edge. */
const GAP = 12;

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** The page's own rule: French takes the singular for 0 and 1, English for 1 only. */
const pluralRules = new Intl.PluralRules(document.documentElement.lang || "fr");

const plural = (pair: readonly [string, string], n: number) =>
  fill(pluralRules.select(n) === "one" ? pair[0] : pair[1], { n });

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * The points of the chart line, in the units of its viewBox: those of `.hover-path` when
 * the chart draws more than its line, such as the steps still to come.
 */
function linePoints(svg: SVGSVGElement): { x: number; y: number }[] {
  const path = svg.querySelector(".hover-path") ?? svg.querySelector(".line");
  const d = path?.getAttribute("d") ?? "";
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    points.push({ x: numbers[i] ?? 0, y: numbers[i + 1] ?? 0 });
  }
  return points;
}

/**
 * Change since the previous session: a rank won or lost, and the points counted across
 * ranks (100 per rank), as `pointsChange` in `history.ts`, which a browser script cannot import.
 */
function delta(
  labels: TipLabels,
  point: readonly [number, number, number],
  previous: readonly [number, number, number] | undefined,
): { text: string; trend: string } {
  if (previous === undefined) return { text: labels.first, trend: "same" };
  const diff = point[1] * 100 + point[2] - (previous[1] * 100 + previous[2]);
  if (point[1] > previous[1]) {
    return { text: fill(labels.rankUp, { n: diff }), trend: "up" };
  }
  if (point[1] < previous[1]) {
    return { text: fill(labels.rankDown, { n: -diff }), trend: "down" };
  }
  if (diff > 0) return { text: fill(labels.gain, { n: diff }), trend: "up" };
  if (diff < 0) return { text: fill(labels.loss, { n: -diff }), trend: "down" };
  return { text: labels.same, trend: "same" };
}

/** The content of the box for one point of one curve, `hint` as its last line. */
function details(
  data: ChartData,
  curve: ChartCurve,
  index: number,
  hint: string | undefined,
): Node[] {
  const point = curve.points[index];
  if (point === undefined) return [];
  const [date, rank, points] = point;
  const labels = data.labels;
  const name = data.ladder[rank] ?? "";
  const top = rank === data.ladder.length - 1;

  const score = element("p", "tip-score");
  const dot = element("span", "tip-dot");
  dot.style.background = data.colors[rank] ?? "";
  // A performance chart brings its own texts; a rank chart writes them from the ladder.
  const value = data.scores?.[index];
  const change =
    data.changes?.[index] ?? delta(labels, point, curve.points[index - 1]);
  score.append(
    dot,
    element(
      "strong",
      "",
      value ?? (top ? name : fill(labels.score, { rank: name, points })),
    ),
    element("span", `tip-delta ${change.trend}`, change.text),
  );

  const { summary, lines } =
    data.sets === undefined
      ? sessionLines(data, curve, date, curve.shares?.[index] ?? [])
      : setLines(labels, data.sets[date] ?? [], data.best?.[date] ?? null);

  const list = element("ul", "tip-list");
  for (const line of lines.slice(0, MAX_LINES)) {
    list.append(lineItem(labels, line));
  }
  if (lines.length > MAX_LINES) {
    list.append(
      element("li", "more", plural(labels.more, lines.length - MAX_LINES)),
    );
  }

  return [
    element("p", "tip-date", data.dates[date] ?? ""),
    score,
    ...(summary === "" ? [] : [element("p", "tip-sum", summary)]),
    list,
    ...(hint === undefined ? [] : [element("p", "tip-hint", hint)]),
  ];
}

/** How the box was last moved, which decides how its session page opens. */
type Input = "mouse" | "touch" | "key";

/** A line of the box, and the points it brought to the curve, if any. */
interface Line {
  readonly text: string;
  readonly share?: number | undefined;
  /** Exercise page: the rank colour of the set that earned the session's rank. */
  readonly best?: string | undefined;
}

function lineItem(labels: TipLabels, line: Line): HTMLLIElement {
  const item = element("li", "");
  if (line.best !== undefined) {
    item.className = "best";
    item.style.setProperty("--rank", line.best);
  }
  const share = line.share;
  if (share === undefined) {
    item.textContent = line.text;
    return item;
  }
  // "{line} · {share}": the share gets the colour of a gain or a loss.
  const [head = "", tail = ""] = labels.withShare.split("{share}");
  item.append(
    fill(head, { line: line.text }),
    element(
      "span",
      share > 0 ? "up" : "down",
      fill(share > 0 ? labels.gain : labels.loss, { n: Math.abs(share) }),
    ),
    fill(tail, { line: line.text }),
  );
  return item;
}

/**
 * History page: the exercises of the session that count for the curve and those not done
 * that day that still moved it, the largest share first, so the line limit never hides
 * where the points came from. Exercises that brought nothing follow in the logged order.
 */
function sessionLines(
  data: ChartData,
  curve: ChartCurve,
  date: number,
  shares: readonly (readonly [number, number, ShareCause])[],
) {
  const labels = data.labels;
  const done = (data.sessions[date] ?? []).filter(
    ([exercise]) =>
      curve.muscle < 0 || data.exercises[exercise]?.[1] === curve.muscle,
  );
  const total = done.reduce((sum, [, sets]) => sum + sets, 0);
  const byExercise = new Map(shares.map((s) => [s[0], s]));
  const name = (exercise: number) => data.exercises[exercise]?.[0] ?? "";
  const lines: Line[] = done.map(([exercise, sets]) => {
    const share = byExercise.get(exercise);
    const parts = [
      fill(labels.exercise, {
        name: name(exercise),
        sets: plural(labels.sets, sets),
      }),
    ];
    if (share?.[2] === "new") parts.push(labels.fresh);
    return { text: parts.join(" · "), share: share?.[1] };
  });
  const doneSet = new Set(done.map(([exercise]) => exercise));
  for (const [exercise, points, cause] of shares) {
    if (doneSet.has(exercise)) continue;
    const why = cause === "new" ? labels.fresh : labels.causes[cause];
    lines.push({ text: `${name(exercise)} · ${why}`, share: points });
  }
  return {
    summary:
      done.length === 0
        ? labels.none
        : `${plural(labels.exercises, done.length)} · ${plural(labels.sets, total)}`,
    lines: lines
      .map((line, i) => ({ line, i }))
      .sort(
        (a, b) =>
          Math.abs(b.line.share ?? 0) - Math.abs(a.line.share ?? 0) ||
          a.i - b.i,
      )
      .map(({ line }) => line),
  };
}

/** Exercise page: the sets of that day, already written by the server, the best outlined. */
function setLines(
  labels: TipLabels,
  sets: readonly string[],
  best: readonly [number, string] | null,
) {
  return {
    summary: sets.length === 0 ? "" : plural(labels.sets, sets.length),
    lines: sets.map((text, i): Line => ({
      text,
      best: i === best?.[0] ? best[1] : undefined,
    })),
  };
}

/**
 * Puts the box on the screen rather than in the chart, so the panel edges never cut it:
 * above the point when there is room, else below, and never past the screen sides.
 */
function placeTip(tip: HTMLElement, svg: SVGSVGElement, x: number, y: number) {
  const chart = svg.getBoundingClientRect();
  const scale = chart.width / svg.viewBox.baseVal.width;
  const px = chart.left + x * scale;
  const py = chart.top + y * scale;
  // Measured from the corner, so the old position cannot squeeze its width.
  tip.style.left = "0";
  tip.style.top = "0";
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  const right = document.documentElement.clientWidth - width - GAP;
  const left = Math.max(GAP, Math.min(px - width / 2, right));
  const above = py - height - GAP;
  tip.style.left = `${String(left)}px`;
  tip.style.top = `${String(above >= GAP ? above : py + GAP)}px`;
}

/** Follows the pointer, a finger or the arrow keys on one copy of one chart. */
class SessionTip {
  /** The chart showing the box, if any: one box serves every chart of the page. */
  static active: { hide(): void } | undefined;
  private index = -1;
  private input: Input = "mouse";
  /** The input the box was drawn for, since its last line depends on it. */
  private drawnFor: Input = "mouse";
  /** A finger touched the session the box already showed: its click opens the page. */
  private again = false;
  private readonly svg: SVGSVGElement;
  private readonly curve: ChartCurve;
  private readonly data: ChartData;
  private readonly tip: HTMLElement;
  private readonly points: { x: number; y: number }[];
  private readonly guide = document.createElementNS(SVG_NS, "line");
  private readonly marker = document.createElementNS(SVG_NS, "circle");

  constructor(
    svg: SVGSVGElement,
    curve: ChartCurve,
    data: ChartData,
    tip: HTMLElement,
  ) {
    this.svg = svg;
    this.curve = curve;
    this.data = data;
    this.tip = tip;
    this.points = linePoints(svg);
    this.guide.setAttribute("class", "guide");
    this.marker.setAttribute("class", "focus");
    this.marker.setAttribute("r", "6");
    svg.append(this.guide, this.marker);
    this.hide();

    svg.tabIndex = 0;
    svg.addEventListener("pointermove", (e) => {
      this.follow(e);
    });
    svg.addEventListener("pointerdown", (e) => {
      const shown = this.index;
      this.follow(e);
      this.again =
        e.pointerType === "touch" && shown >= 0 && shown === this.index;
    });
    svg.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && document.activeElement !== svg) {
        this.hide();
      }
    });
    svg.addEventListener("focus", () => {
      // Reached with Tab: a pointer would already have chosen a session.
      if (this.index < 0) {
        this.input = "key";
        this.show(this.points.length - 1);
      }
    });
    svg.addEventListener("blur", () => {
      this.hide();
    });
    svg.addEventListener("keydown", (e) => {
      this.key(e);
    });
    // A browser sends a click for a tap but not for a finger that scrolls the page.
    if (data.links !== undefined) {
      svg.classList.add("opens");
      svg.addEventListener("click", () => {
        if (this.input !== "touch" || this.again) this.open();
      });
    }
  }

  /** The session page of a point, on the muscle's line for a muscle chart. */
  private address(index: number): string | undefined {
    const date = this.curve.points[index]?.[0];
    const page = date === undefined ? undefined : this.data.links?.[date];
    if (page == null) return;
    return this.curve.anchor === undefined
      ? page
      : `${page}#${this.curve.anchor}`;
  }

  private open() {
    const address = this.address(this.index);
    if (address !== undefined) window.location.assign(address);
  }

  private follow(event: PointerEvent) {
    this.input = event.pointerType === "touch" ? "touch" : "mouse";
    const matrix = this.svg.getScreenCTM();
    if (matrix === null) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    let nearest = 0;
    this.points.forEach((p, i) => {
      const best = this.points[nearest];
      if (
        best !== undefined &&
        Math.abs(p.x - at.x) < Math.abs(best.x - at.x)
      ) {
        nearest = i;
      }
    });
    this.show(nearest);
  }

  private key(event: KeyboardEvent) {
    const last = this.points.length - 1;
    const moves: Record<string, number> = {
      ArrowLeft: Math.max(0, this.index - 1),
      ArrowRight: Math.min(last, this.index + 1),
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      this.input = "key";
      this.show(next);
    } else if (event.key === "Enter" && this.index >= 0) {
      event.preventDefault();
      this.open();
    } else if (event.key === "Escape") {
      this.hide();
    }
  }

  private show(index: number) {
    const point = this.points[index];
    const rank = this.curve.points[index]?.[1];
    if (point === undefined || rank === undefined) return;
    if (SessionTip.active !== this) SessionTip.active?.hide();
    SessionTip.active = this;
    if (index !== this.index || this.input !== this.drawnFor) {
      this.index = index;
      this.drawnFor = this.input;
      const hint =
        this.address(index) === undefined
          ? undefined
          : this.data.labels.open[this.input];
      this.tip.replaceChildren(...details(this.data, this.curve, index, hint));
    }
    const { x, y } = point;
    this.marker.setAttribute("cx", String(x));
    this.marker.setAttribute("cy", String(y));
    this.marker.style.fill = this.data.colors[rank] ?? "";
    const top = this.svg.viewBox.baseVal;
    this.guide.setAttribute("x1", String(x));
    this.guide.setAttribute("x2", String(x));
    this.guide.setAttribute("y1", String(top.y));
    this.guide.setAttribute("y2", String(top.y + top.height));
    this.guide.removeAttribute("visibility");
    this.marker.removeAttribute("visibility");
    this.tip.hidden = false;
    this.place(x, y);
  }

  private place(x: number, y: number) {
    placeTip(this.tip, this.svg, x, y);
  }

  hide() {
    this.index = -1;
    if (SessionTip.active === this) {
      this.tip.hidden = true;
      SessionTip.active = undefined;
    }
    this.guide.setAttribute("visibility", "hidden");
    this.marker.setAttribute("visibility", "hidden");
  }
}

// Each chart reads the data block its `data-chart` names, the page's only block otherwise.
const blocks = new Map<string, ChartData | null>();
function dataOf(id: string): ChartData | null {
  let data = blocks.get(id);
  if (data === undefined) {
    const source = document.getElementById(id)?.textContent;
    data = source == null ? null : (JSON.parse(source) as ChartData);
    blocks.set(id, data);
  }
  return data;
}

/**
 * Follows the pointer, a finger or the arrow keys over the columns of the chart of what
 * each rank needs, one copy of it, and gives the rank under them.
 */
class ColumnTip {
  private index = -1;
  private input: Input = "mouse";
  /** The input the box was drawn for, since its last line depends on it. */
  private drawnFor: Input = "mouse";
  /** A finger touched the column the box already showed: its click presses the button. */
  private again = false;
  /** Start of the ids of the buttons the columns press, in the calculator. */
  private readonly press: string | undefined;
  private readonly svg: SVGSVGElement;
  private readonly data: NeededTipData;
  private readonly tip: HTMLElement;
  private readonly line: { x: number; y: number }[];
  private readonly left: number;
  private readonly column: number;
  private readonly top: number;
  private readonly bottom: number;
  private readonly shade = document.createElementNS(SVG_NS, "rect");
  private readonly guide = document.createElementNS(SVG_NS, "line");
  private readonly marker = document.createElementNS(SVG_NS, "circle");

  constructor(svg: SVGSVGElement, data: NeededTipData, tip: HTMLElement) {
    this.svg = svg;
    this.data = data;
    this.tip = tip;
    this.line = linePoints(svg);
    const [left = 0, column = 1, top = 0, bottom = 0] = (
      svg.dataset["plot"] ?? ""
    )
      .split(" ")
      .map(Number);
    this.left = left;
    this.column = column;
    this.top = top;
    this.bottom = bottom;
    this.shade.setAttribute("class", "column-focus");
    this.guide.setAttribute("class", "guide");
    this.marker.setAttribute("class", "focus");
    this.marker.setAttribute("r", "5");
    this.marker.style.fill = "var(--surface)";
    // The shade goes under the grid and the curve, the guide and ring over them.
    svg.insertBefore(this.shade, svg.querySelector(".rung"));
    svg.append(this.guide, this.marker);
    this.hide();

    this.press = svg.dataset["press"];
    svg.tabIndex = 0;
    svg.addEventListener("pointermove", (e) => {
      this.follow(e);
    });
    svg.addEventListener("pointerdown", (e) => {
      const shown = this.index;
      this.follow(e);
      this.again =
        e.pointerType === "touch" && shown >= 0 && shown === this.index;
    });
    svg.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && document.activeElement !== svg) {
        this.hide();
      }
    });
    svg.addEventListener("focus", () => {
      if (this.index < 0) {
        this.input = "key";
        this.show(this.data.current);
      }
    });
    svg.addEventListener("blur", () => {
      this.hide();
    });
    svg.addEventListener("keydown", (e) => {
      this.key(e);
    });
    // A browser sends a click for a tap but not for a finger that scrolls the page.
    if (this.press !== undefined) {
      svg.classList.add("opens");
      svg.addEventListener("click", () => {
        if (this.input !== "touch" || this.again) this.pressButton();
      });
    }
  }

  /** The button the shown column presses, absent for a rank its field cannot take. */
  private button(index: number): HTMLButtonElement | undefined {
    if (this.press === undefined || index < 0) return;
    const button = document.getElementById(`${this.press}${String(index)}`);
    return button instanceof HTMLButtonElement ? button : undefined;
  }

  private pressButton() {
    this.button(this.index)?.click();
  }

  private follow(event: PointerEvent) {
    this.input = event.pointerType === "touch" ? "touch" : "mouse";
    const matrix = this.svg.getScreenCTM();
    if (matrix === null) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    const last = this.data.columns.length - 1;
    const index = Math.floor((at.x - this.left) / this.column);
    this.show(Math.max(0, Math.min(last, index)));
  }

  private key(event: KeyboardEvent) {
    const last = this.data.columns.length - 1;
    const moves: Record<string, number> = {
      ArrowLeft: Math.max(0, this.index - 1),
      ArrowRight: Math.min(last, this.index + 1),
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      this.input = "key";
      this.show(next);
    } else if (event.key === "Enter" && this.button(this.index)) {
      event.preventDefault();
      this.pressButton();
    } else if (event.key === "Escape") {
      this.hide();
    }
  }

  /** Height of the curve where a column starts; the curve has a corner there. */
  private curveAt(x: number): number {
    let best = this.line[0];
    for (const p of this.line) {
      if (best === undefined || Math.abs(p.x - x) < Math.abs(best.x - x)) {
        best = p;
      }
    }
    return best?.y ?? this.bottom;
  }

  private show(index: number) {
    const column = this.data.columns[index];
    if (column === undefined) return;
    if (SessionTip.active !== this) SessionTip.active?.hide();
    SessionTip.active = this;
    if (index !== this.index || this.input !== this.drawnFor) {
      this.index = index;
      this.drawnFor = this.input;
      const score = element("p", "tip-score");
      const dot = element("span", "tip-dot");
      dot.style.background = column.color;
      score.append(dot, element("strong", "", column.rank));
      const lines: Node[] = [score];
      if (column.start !== undefined)
        lines.push(element("p", "", column.start));
      if (column.gap !== undefined) {
        lines.push(
          element(
            "p",
            column.gap.up ? "tip-delta up" : "tip-delta",
            column.gap.text,
          ),
        );
      }
      if (this.data.press !== undefined && this.button(index)) {
        lines.push(element("p", "tip-hint", this.data.press[this.input]));
      }
      this.tip.replaceChildren(...lines);
    }
    const x = this.left + index * this.column;
    const y = this.curveAt(x);
    this.shade.setAttribute("x", String(x));
    this.shade.setAttribute("y", String(this.top));
    this.shade.setAttribute("width", String(this.column));
    this.shade.setAttribute("height", String(this.bottom - this.top));
    this.guide.setAttribute("x1", String(x));
    this.guide.setAttribute("x2", String(x));
    this.guide.setAttribute("y1", String(this.top));
    this.guide.setAttribute("y2", String(this.bottom));
    this.marker.setAttribute("cx", String(x));
    this.marker.setAttribute("cy", String(y));
    for (const part of [this.shade, this.guide, this.marker]) {
      part.removeAttribute("visibility");
    }
    this.tip.hidden = false;
    placeTip(this.tip, this.svg, x, y);
  }

  hide() {
    this.index = -1;
    if (SessionTip.active === this) {
      this.tip.hidden = true;
      SessionTip.active = undefined;
    }
    for (const part of [this.shade, this.guide, this.marker]) {
      part.setAttribute("visibility", "hidden");
    }
  }
}

/**
 * Sent once a new chart is in: by the live calculator, and by `swap.ts` and `marks.ts`
 * after they draw a page in place, as `CHARTS_SWAPPED` there.
 */
const CHARTS_SWAPPED = "charts-swapped";

/** The one box all charts share, made with the first chart. */
let sharedTip: HTMLElement | undefined;

function tipBox(): HTMLElement {
  if (sharedTip !== undefined) return sharedTip;
  const tip = element("div", "tip");
  tip.setAttribute("role", "status");
  tip.hidden = true;
  document.body.append(tip);
  // The box stays where it was drawn, so it goes away once the page moves under it.
  for (const event of ["scroll", "resize"]) {
    window.addEventListener(event, () => SessionTip.active?.hide(), {
      passive: true,
    });
  }
  sharedTip = tip;
  return tip;
}

/** Charts already followed, so a second pass leaves them alone. */
const bound = new WeakSet<SVGSVGElement>();

function bindCharts() {
  for (const svg of document.querySelectorAll<SVGSVGElement>(
    "svg.chart[data-needed]",
  )) {
    if (bound.has(svg)) continue;
    const source = document.getElementById(
      svg.dataset["needed"] ?? "",
    )?.textContent;
    if (source != null) {
      bound.add(svg);
      new ColumnTip(svg, JSON.parse(source) as NeededTipData, tipBox());
    }
  }
  for (const svg of document.querySelectorAll<SVGSVGElement>(
    "svg.chart[data-curve]",
  )) {
    if (bound.has(svg)) continue;
    const data = dataOf(svg.dataset["chart"] ?? "chart-data");
    const curve = data?.curves[Number(svg.dataset["curve"])];
    if (data != null && curve !== undefined) {
      bound.add(svg);
      new SessionTip(svg, curve, data, tipBox());
    }
  }
}

bindCharts();
// A new chart came in (a calculator result, a page drawn in place): follow it.
document.addEventListener(CHARTS_SWAPPED, () => {
  SessionTip.active?.hide();
  bindCharts();
});

const PANE_LINK = ".chart-switch a[data-pane], .pane-switch a[data-pane]";

// The switch above the two charts of an exercise, or above the history and what comes
// next, shows one or the other in place, and keeps the choice in the address without a
// new history entry, so Back still leaves. The listener sits on the document, so a
// switch drawn in place works too.
document.addEventListener("click", (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
    return;
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>(PANE_LINK);
  if (link === null) return;
  event.preventDefault();
  SessionTip.active?.hide();
  const pane = link.dataset["pane"];
  for (const other of document.querySelectorAll<HTMLAnchorElement>(PANE_LINK)) {
    if (other === link) other.setAttribute("aria-current", "true");
    else other.removeAttribute("aria-current");
  }
  for (const div of document.querySelectorAll<HTMLElement>(
    ".chart-pane[data-pane]",
  )) {
    div.hidden = div.dataset["pane"] !== pane;
  }
  history.replaceState(history.state, "", link.href);
});
