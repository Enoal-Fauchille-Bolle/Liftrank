import { describe, expect, it } from "vitest";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { cellId, cellsText, partCells, type Cells } from "./cells.ts";
import { blockLines, pickBlockLines, type Side } from "./block-lines.ts";
import { FILES, type StoredFile } from "./enums.ts";
import { readReferenceFiles } from "./files.ts";
import { applyMergeChoices, mergeLines, mergeReferenceFiles } from "./merge.ts";

const data = readReferenceFiles(EXAMPLES_DIR);

const COLUMNS = ["exercise", "from", "until", "entry", "equipment", "comment"];

/** Load rules written as CSV lines without quotes. */
function rules(...rows: string[]): Cells {
  const cells = new Map<string, string>();
  rows.forEach((row, i) => {
    row.split(",").forEach((value, c) => {
      cells.set(cellId(String(i), "", COLUMNS[c] ?? ""), value);
    });
  });
  return cells;
}

const anchors = (...values: number[]): Cells =>
  new Map(values.map((v, i) => [cellId(String(i), "", ""), String(v)]));

const scale = partCells(FILES.scale, {
  scale: { scale: data.scale, emblems: data.emblems },
});

/** A copy of `cells` with some cells set, or removed with `undefined`. */
function edit(cells: Cells, changes: [string, string | null | undefined][]) {
  const out = new Map(cells);
  for (const [id, value] of changes) {
    if (value === undefined) out.delete(id);
    else out.set(id, value);
  }
  return out;
}

/** Which side holds each line, as `id: last/yours/file`, easier to read in a test. */
function shown(file: StoredFile, last: Cells, yours: Cells, theirs: Cells) {
  return (blockLines(file, last, yours, theirs) ?? []).map((line) => {
    const sides = [
      line.last && "last",
      line.yours && "yours",
      line.theirs && "file",
    ].filter(Boolean);
    return `${line.id.replaceAll("\u0001", " ")}: ${sides.join("/")}${line.required ? " (required)" : ""}`;
  });
}

/** The text of a block built from line picks. */
function picked(
  file: StoredFile,
  sides: { last: Cells; yours: Cells; theirs: Cells },
  picks: [string, Side][],
) {
  const result = pickBlockLines(file, sides, new Map(picks));
  if (!result?.ok) throw new Error(JSON.stringify(result));
  return cellsText(file, result.cells);
}

describe("load rules line by line", () => {
  const curlEz = "Barbell curl,2026-01-01,2026-03-31,add_empty_weight,EZ bar,";
  const curl = "Barbell curl,2026-04-01,,as_entered,,";
  const bench =
    "Bench press,2025-12-01,2025-12-31,not_comparable,,Machine not recorded";
  const pullUp =
    "Assisted pull-up,2026-01-01,,not_comparable,,Assisted exercise";
  const dips = "Dips,2026-02-01,,not_comparable,,Belt not recorded";
  const last = rules(curlEz, curl, bench);
  // By hand: a rule added after the first curl, the bench comment changed.
  const yours = rules(
    curlEz,
    dips,
    curl,
    bench.replace("Machine", "Smith machine"),
  );
  // The file: the second curl rule dropped, a pull-up rule added.
  const theirs = rules(curlEz, bench, pullUp);
  const id = (row: string, n = 0) =>
    `${row
      .split(",")
      .map((v, c) => [COLUMNS[c] ?? "", v] as const)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([f, v]) => `${f}=${v}`)
      .join("\u0001")}#${String(n)}`;

  it("shows the file's rules in its order, hand rules where they were", () => {
    const lines = blockLines(FILES.loadRules, last, yours, theirs) ?? [];
    expect(lines.map((l) => l.id)).toEqual([
      id(curlEz),
      id(dips),
      id(curl),
      id(bench.replace("Machine", "Smith machine")),
      id(bench),
      id(pullUp),
    ]);
    // A rule both sides hold is one line; an edited rule is two.
    expect(lines[0]?.yours && lines[0].theirs).toBeDefined();
    expect(lines[3]?.theirs).toBeUndefined();
    expect(lines[4]?.yours).toBeUndefined();
    expect(lines.every((l) => !l.required)).toBe(true);
  });

  it("keeps the rules ticked, numbered again", () => {
    const text = picked(FILES.loadRules, { last, yours, theirs }, [
      [id(curlEz), "file"],
      [id(dips), "yours"],
      [id(bench.replace("Machine", "Smith machine")), "yours"],
      [id(pullUp), "file"],
    ]);
    expect(text).toBe(
      [
        COLUMNS.join(","),
        curlEz,
        dips,
        bench.replace("Machine", "Smith machine"),
        pullUp,
        "",
      ].join("\n"),
    );
  });

  it("tells two equal rules apart by their occurrence", () => {
    const lines = blockLines(
      FILES.loadRules,
      new Map(),
      rules(curl, curl),
      rules(curl),
    );
    expect(lines?.map((l) => l.id)).toEqual([id(curl), id(curl, 1)]);
  });
});

describe("anchors line by line", () => {
  const last = anchors(0, 8, 25, 55, 85, 97);
  const yours = anchors(0, 10, 25, 55, 85, 97);
  const theirs = anchors(0, 8, 25, 60, 85, 97);

  it("offers one required line per position", () => {
    expect(shown(FILES.percentileAnchors, last, yours, theirs)).toEqual(
      ["0", "1", "2", "3", "4", "5"].map(
        (p) => `anchor:${p}: last/yours/file (required)`,
      ),
    );
  });

  it("takes each position from its side", () => {
    const picks = ["0", "1", "2", "3", "4", "5"].map((p): [string, Side] => [
      `anchor:${p}`,
      p === "1" ? "yours" : "file",
    ]);
    expect(
      picked(FILES.percentileAnchors, { last, yours, theirs }, picks),
    ).toBe("[0, 10, 25, 60, 85, 97]\n");
  });

  it("names the positions left without a side", () => {
    const result = pickBlockLines(
      FILES.percentileAnchors,
      { last, yours, theirs },
      new Map([["anchor:0", "file"]]),
    );
    expect(result).toEqual({
      ok: false,
      unresolved: ["anchor:1", "anchor:2", "anchor:3", "anchor:4", "anchor:5"],
    });
  });

  it("offers no lines for anchors of a different length", () => {
    expect(
      blockLines(FILES.percentileAnchors, last, yours, anchors(0, 8, 25)),
    ).toBeUndefined();
  });
});

describe("percentile scale line by line", () => {
  // By hand: Titan renamed Legend, with its colour; the file: a new ceiling and Iron 1 grey.
  const yours = new Map(
    [
      ...edit(scale, [
        [cellId("colors", "Titan", ""), undefined],
        [cellId("dots", "Titan", ""), undefined],
        [cellId("families", "Titan", ""), undefined],
      ]),
    ].map(([id, value]) => [id, value === "Titan" ? "Legend" : value]),
  );
  yours.set(cellId("colors", "Legend", ""), "#ffffff");
  const theirs = edit(scale, [
    [cellId("ceiling", "", ""), "99"],
    [cellId("colors", "Iron 1", ""), "#808080"],
  ]);

  it("offers the ceiling, then each rank with its emblem, a hand rank after the one it followed", () => {
    const lines = shown(FILES.scale, scale, yours, theirs);
    expect(lines[0]).toBe("ceiling: last/yours/file (required)");
    expect(lines[1]).toBe("rank:Iron 1: last/yours/file");
    expect(lines.slice(-2)).toEqual([
      "rank:Legend: yours",
      "rank:Titan: last/file",
    ]);
    const iron = blockLines(FILES.scale, scale, yours, theirs)?.[1];
    expect(iron?.theirs?.get(cellId("colors", "Iron 1", ""))).toBe("#808080");
  });

  it("builds the scale from the ranks picked", () => {
    const lines = blockLines(FILES.scale, scale, yours, theirs) ?? [];
    const picks = lines
      .filter((l) => l.id !== "rank:Titan")
      .map((l): [string, Side] => [
        l.id,
        l.id === "rank:Legend" ? "yours" : "file",
      ]);
    const json = JSON.parse(
      picked(FILES.scale, { last: scale, yours, theirs }, picks),
    ) as {
      ceiling: number;
      ranks: { name: string }[];
      colors: Record<string, string>;
      dots?: Record<string, number>;
    };
    expect(json.ceiling).toBe(99);
    expect(json.ranks.at(-1)).toEqual({ name: "Legend", share: 0.4 });
    expect(json.ranks).toHaveLength(25);
    expect(json.colors["Iron 1"]).toBe("#808080");
    expect(json.colors.Legend).toBe("#ffffff");
    expect(json.colors.Titan).toBeUndefined();
    expect(json.dots).toBeUndefined();
  });

  it("offers no lines for scales of a different basis", () => {
    const level = partCells(FILES.scale, {
      scale: {
        scale: { basis: "level", levels: [{ divisions: ["Low"] }], top: "Top" },
        emblems: new Map(),
      },
    });
    expect(blockLines(FILES.scale, scale, scale, level)).toBeUndefined();
  });
});

describe("level scale line by line", () => {
  const levelScale = (levels: string[][], top: string, color: string) =>
    partCells(FILES.scale, {
      scale: {
        scale: {
          basis: "level",
          levels: levels.map((divisions) => ({ divisions })),
          top,
        },
        emblems: new Map([
          ["Low 3", { color, dots: null, family: null }],
          ["Top", { color: "#ffcc00", dots: 3, family: null }],
        ]),
      },
    });
  const last = levelScale([["Low 1", "Low 2"], ["High"]], "Top", "#000000");
  const yours = levelScale(
    [["Low 1", "Low 2", "Low 3"], ["High"]],
    "Top",
    "#111111",
  );
  const theirs = levelScale(
    [
      ["Low 1", "Low 2"],
      ["High 1", "High 2"],
    ],
    "Top",
    "#000000",
  );

  it("offers one line per level, then the top rank and the emblems of no rank", () => {
    expect(shown(FILES.scale, last, yours, theirs)).toEqual([
      "level:0: last/yours/file (required)",
      "level:1: last/yours/file (required)",
      "top: last/yours/file (required)",
      "emblem:Low 3: last/file",
    ]);
  });

  it("takes a level with the emblems of its ranks", () => {
    const json = JSON.parse(
      picked(FILES.scale, { last, yours, theirs }, [
        ["level:0", "yours"],
        ["level:1", "file"],
        ["top", "file"],
      ]),
    ) as unknown;
    expect(json).toEqual({
      basis: "level",
      levels: [
        { divisions: ["Low 1", "Low 2", "Low 3"] },
        { divisions: ["High 1", "High 2"] },
      ],
      top: "Top",
      colors: { "Low 3": "#111111", Top: "#ffcc00" },
      dots: { Top: 3 },
    });
  });
});

describe("applyMergeChoices with line picks", () => {
  const last = anchors(0, 8, 25, 55, 85, 97);
  const yours = anchors(0, 10, 25, 55, 85, 97);
  const theirs = anchors(0, 8, 25, 60, 85, 97);
  const merge = mergeReferenceFiles(
    new Map([[FILES.percentileAnchors, { last, yours, file: theirs }]]),
  );
  const [change] = merge.changes;
  const blockId = `block:${FILES.percentileAnchors}`;

  it("builds a conflict line by line", () => {
    expect(change?.outcome).toBe("conflict");
    const picks = new Map(
      (change ? (mergeLines(change) ?? []) : []).map((l): [string, Side] => [
        l.id,
        l.id === "anchor:1" ? "yours" : "file",
      ]),
    );
    const result = applyMergeChoices(
      merge,
      new Map(),
      new Map([[blockId, picks]]),
    );
    expect(
      result.ok &&
        cellsText(
          FILES.percentileAnchors,
          result.files.get(FILES.percentileAnchors) ?? new Map(),
        ),
    ).toBe("[0, 10, 25, 60, 85, 97]\n");
  });

  it("names a required line left without a side", () => {
    const result = applyMergeChoices(
      merge,
      new Map(),
      new Map([[blockId, new Map<string, Side>([["anchor:0", "file"]])]]),
    );
    expect(result.ok ? [] : result.unresolved).toContain(`${blockId}|anchor:1`);
  });

  it("offers no lines for the thresholds with the anchors", () => {
    const standards = (levels: number) =>
      new Map(
        Array.from({ length: levels }, (_, i) => [
          cellId("bench-press", "80", `level_${String(i + 1)}`),
          String(40 + 20 * i),
        ]),
      );
    const package_ = mergeReferenceFiles(
      new Map([
        [
          FILES.standards,
          { last: standards(5), yours: standards(5), file: standards(6) },
        ],
      ]),
      { last, yours: last },
    );
    const [block] = package_.changes;
    expect(block?.kind).toBe("block");
    expect(block && mergeLines(block)).toBeUndefined();
  });
});
