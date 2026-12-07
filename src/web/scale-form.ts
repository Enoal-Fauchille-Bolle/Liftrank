// The forms of « Échelle des rangs »: the ceiling of a percentile scale, and the form of
// one rank (name, share, colour, dots, family, place). The list shows the highest rank
// first, so « Placer après » and « ↑ » « ↓ » follow that order.
import {
  compensatedSum,
  type PercentileScale,
  type RankingData,
  type RankScale,
} from "../ranking/index.ts";
import { splitFamilies } from "../reference/files.ts";
import type { RankEmblem, ReferenceParts } from "../reference/types.ts";
import { currentRanks } from "./current-ranks.ts";
import { text } from "./language.ts";
import { scaleNames } from "./level-form.ts";
import { numberText, typedNumber } from "./standard-form.ts";

/** A saved scale with its emblems, as `ReferenceParts` holds it. */
export type ScalePart = NonNullable<ReferenceParts["scale"]>;

/** The value of « + Nouvelle famille » in the family list. */
export const NEW_FAMILY = "+";
/** The value of « Autre couleur » among the swatches. */
export const OTHER_COLOR = "other";
/** The value of « Placer après » that puts the rank at the head of the list: the highest. */
export const AT_TOP = "";
/** The ceiling values of the pick list besides the levels. */
export const NO_CEILING = "none";
export const OTHER_CEILING = "other";

const HEX = /^#[0-9a-fA-F]{6}$/;
const NO_EMBLEM: RankEmblem = { color: null, dots: null, family: null };

/** The fields of the rank form, as typed. */
export interface RankTyped {
  /** The name before this edit; empty for a new rank. */
  readonly original: string;
  readonly name: string;
  readonly share: string;
  /** A `#rrggbb` swatch, `OTHER_COLOR` or empty for none. */
  readonly color: string;
  /** The colour chooser's value, read with `OTHER_COLOR`. */
  readonly otherColor: string;
  /** 1 to 12, or empty for the count the name gives. */
  readonly dots: string;
  /** A family of the scale, `NEW_FAMILY` or empty for none. */
  readonly family: string;
  readonly newFamily: string;
  /** The rank this one follows in the list, or `AT_TOP`. */
  readonly after: string;
}

export type RankField =
  "name" | "share" | "color" | "dots" | "family" | "after" | "ceiling";

export interface RankProblem {
  readonly field: RankField;
  readonly message: string;
}

/** The rank names as the list shows them: the highest first. */
export const listOrder = (scale: RankScale): string[] =>
  scaleNames(scale).reverse();

/** The emblem of a rank, with every field empty when the file gives none. */
export const emblemOf = (part: ScalePart, name: string): RankEmblem =>
  part.emblems.get(name) ?? NO_EMBLEM;

/** The colours of the scale, each with its ranks, from the highest rank down. */
export function scaleColors(
  part: ScalePart,
): { color: string; ranks: string[] }[] {
  const colors = new Map<string, string[]>();
  for (const name of listOrder(part.scale)) {
    const color = part.emblems.get(name)?.color?.toLowerCase();
    if (color != null) colors.set(color, [...(colors.get(color) ?? []), name]);
  }
  return [...colors].map(([color, ranks]) => ({ color, ranks }));
}

/** The families of the scale, from the highest rank down. */
export function scaleFamilies(part: ScalePart): string[] {
  const families = listOrder(part.scale)
    .map((name) => part.emblems.get(name)?.family ?? null)
    .filter((f) => f !== null);
  return [...new Set(families)];
}

/** The sum of the shares, which the ranking brings back to 100. */
export const shareTotal = (scale: PercentileScale) =>
  compensatedSum(scale.ranks.map((r) => r.share));

/** The form of a saved rank, before any change. */
export function rankTyped(part: ScalePart, name: string): RankTyped {
  const order = listOrder(part.scale);
  const at = order.indexOf(name);
  const emblem = emblemOf(part, name);
  const share =
    part.scale.basis === "percentile"
      ? part.scale.ranks.find((r) => r.name === name)?.share
      : undefined;
  return {
    original: name,
    name,
    share: share === undefined ? "" : numberText(share),
    color: emblem.color?.toLowerCase() ?? "",
    otherColor: "",
    dots: emblem.dots === null ? "" : String(emblem.dots),
    family: emblem.family ?? "",
    newFamily: "",
    after: at <= 0 ? AT_TOP : (order[at - 1] ?? AT_TOP),
  };
}

/** The form of a new rank: above the highest, with nothing else filled. */
export const newRankTyped = (): RankTyped => ({
  original: "",
  name: "",
  share: "",
  color: "",
  otherColor: "",
  dots: "",
  family: "",
  newFamily: "",
  after: AT_TOP,
});

/** What the rank form gives once read. */
export interface RankRead {
  readonly name: string;
  readonly share: number;
  readonly emblem: RankEmblem;
}

/** The rank the form gives, or its first problem; `part` is the saved scale. */
export function readRank(
  typed: RankTyped,
  part: ScalePart,
): RankRead | RankProblem {
  const p = text().import.edit.scale.problems;
  const name = typed.name.trim();
  if (name === "") return { field: "name", message: p.name };
  const others = scaleNames(part.scale).filter((n) => n !== typed.original);
  if (others.includes(name)) {
    return { field: "name", message: p.nameTaken(name) };
  }
  let share = 0;
  if (part.scale.basis === "percentile") {
    const n = typedNumber(typed.share);
    if (n === undefined || n <= 0) return { field: "share", message: p.share };
    share = n;
  }
  const color =
    typed.color === OTHER_COLOR ? typed.otherColor.trim() : typed.color.trim();
  if (color !== "" && !HEX.test(color)) {
    return { field: "color", message: p.color };
  }
  let dots: number | null = null;
  if (typed.dots !== "") {
    dots = Number(typed.dots);
    if (!Number.isInteger(dots) || dots < 1 || dots > 12) {
      return { field: "dots", message: p.dots };
    }
  }
  const family =
    typed.family === NEW_FAMILY ? typed.newFamily.trim() : typed.family;
  if (typed.family === NEW_FAMILY && family === "") {
    return { field: "family", message: p.family };
  }
  if (typed.after !== AT_TOP && !others.includes(typed.after)) {
    return { field: "after", message: p.after };
  }
  return {
    name,
    share,
    emblem: {
      color: color === "" ? null : color.toLowerCase(),
      dots,
      family: family === "" ? null : family,
    },
  };
}

/** A percentile scale whose ranks follow `ladder`, from the lowest, sharing out `shares`. */
function percentileLadder(
  scale: PercentileScale,
  ladder: readonly string[],
  shares: ReadonlyMap<string, number>,
): PercentileScale {
  return {
    ...scale,
    ranks: ladder.map((name) => ({ name, share: shares.get(name) ?? 0 })),
  };
}

/** The scale with its ranks put in `order`, the list order (highest first). */
function reordered(part: ScalePart, order: readonly string[]): ScalePart {
  const scale = part.scale;
  if (scale.basis !== "percentile") return part;
  const shares = new Map(scale.ranks.map((r) => [r.name, r.share]));
  return {
    ...part,
    scale: percentileLadder(scale, [...order].reverse(), shares),
  };
}

/**
 * The scale with `rank` saved: a renamed rank keeps its emblem under the new name, and
 * the rank goes right after `typed.after` in the list, or at its head.
 */
export function withRank(
  part: ScalePart,
  typed: Pick<RankTyped, "original" | "after">,
  rank: RankRead,
): ScalePart {
  const scale = part.scale;
  if (scale.basis !== "percentile") return part;
  const shares = new Map(scale.ranks.map((r) => [r.name, r.share]));
  shares.delete(typed.original);
  shares.set(rank.name, rank.share);
  const rest = listOrder(scale).filter((n) => n !== typed.original);
  const at = typed.after === AT_TOP ? 0 : rest.indexOf(typed.after) + 1;
  const order = [...rest.slice(0, at), rank.name, ...rest.slice(at)];
  const emblems = new Map(part.emblems);
  emblems.delete(typed.original);
  const { color, dots, family } = rank.emblem;
  if (color !== null || dots !== null || family !== null) {
    emblems.set(rank.name, rank.emblem);
  }
  return {
    scale: percentileLadder(scale, [...order].reverse(), shares),
    emblems,
  };
}

/** The scale without `name` and its emblem; the other shares keep their values. */
export function withoutRank(part: ScalePart, name: string): ScalePart {
  const scale = part.scale;
  const emblems = new Map(part.emblems);
  emblems.delete(name);
  if (scale.basis !== "percentile") return part;
  return {
    scale: { ...scale, ranks: scale.ranks.filter((r) => r.name !== name) },
    emblems,
  };
}

/** A muscle, an exercise or the overall rank holding a deleted rank today. */
export interface RankHolder {
  readonly kind: "overall" | "muscle" | "exercise";
  /** The muscle or exercise; empty for the overall rank. */
  readonly name: string;
  readonly after: string;
}

/**
 * What holds `rank` at the last session, and its rank once the scale is `next`: the
 * overall rank first, then the muscles, then the exercises.
 */
export function rankHolders(
  data: RankingData,
  rank: string,
  next: RankScale,
): RankHolder[] {
  const ranked = (scale: RankScale) => {
    const rows = new Map<string, { kind: RankHolder["kind"]; rank: string }>();
    for (const row of currentRanks({ ...data, scale }).rows) {
      if (row.kind === "unranked_exercise") continue;
      const name =
        row.kind === "overall"
          ? ""
          : row.kind === "muscle"
            ? row.muscle
            : row.exercise;
      rows.set(`${row.kind}:${name}`, { kind: row.kind, rank: row.rank });
    }
    return rows;
  };
  const after = ranked(next);
  const holders: RankHolder[] = [];
  for (const [key, row] of ranked(data.scale)) {
    const now = after.get(key);
    if (row.rank !== rank || now === undefined) continue;
    holders.push({
      kind: row.kind,
      name: key.slice(row.kind.length + 1),
      after: now.rank,
    });
  }
  const order = { overall: 0, muscle: 1, exercise: 2 };
  return holders.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The scale with `name` swapped with its neighbour: « up » is towards the highest. */
export function movedRank(
  part: ScalePart,
  name: string,
  direction: "up" | "down",
): ScalePart {
  const order = listOrder(part.scale);
  const at = order.indexOf(name);
  const to = direction === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= order.length) return part;
  [order[at], order[to]] = [order[to] ?? name, name];
  return reordered(part, order);
}

/** The first family whose ranks would no longer follow each other, if any. */
export const splitFamily = (part: ScalePart): string | undefined =>
  splitFamilies(scaleNames(part.scale), part.emblems)[0];

/** The ceiling the pick list gives, or its problem. */
export function readCeiling(
  choice: string,
  other: string,
): number | null | RankProblem {
  const p = text().import.edit.scale.problems;
  if (choice === NO_CEILING) return null;
  const n = choice === OTHER_CEILING ? typedNumber(other) : typedNumber(choice);
  if (n === undefined || n <= 0 || n > 100) {
    return { field: "ceiling", message: p.ceiling };
  }
  return n;
}
