// The forms of « Échelle des rangs »: the ceiling of a percentile scale, and the form of
// one rank (name, share or zone, colour, dots, family, place). The list shows the highest
// rank first, so « Placer après » and « ↑ » « ↓ » follow that order.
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
/** The value of « Placer après » that puts the rank at the head of its zone's list. */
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
  /** The zone of a level scale's rank, from 0 below level 1; empty otherwise. */
  readonly zone: string;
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
  "name" | "share" | "zone" | "color" | "dots" | "family" | "after" | "ceiling";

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

/** The top rank of a level scale, reached at the last level; undefined otherwise. */
export const topRank = (scale: RankScale) =>
  scale.basis === "level" ? scale.top : undefined;

/**
 * The ranks of each zone, from the lowest: a level scale has one zone per gap below a
 * level, its top rank aside; a percentile scale has a single zone.
 */
export const zonesOf = (scale: RankScale): string[][] =>
  scale.basis === "percentile"
    ? [scale.ranks.map((r) => r.name)]
    : scale.levels.map((l) => [...l.divisions]);

/** The zone holding `name`; undefined for the top rank or a name not in the scale. */
export function zoneOf(scale: RankScale, name: string): number | undefined {
  const at = zonesOf(scale).findIndex((zone) => zone.includes(name));
  return at < 0 ? undefined : at;
}

/** The first zone with no rank left, if any. */
export function emptyZone(scale: RankScale): number | undefined {
  const at = zonesOf(scale).findIndex((zone) => zone.length === 0);
  return at < 0 ? undefined : at;
}

const sharesOf = (scale: RankScale) =>
  new Map(
    scale.basis === "percentile"
      ? scale.ranks.map((r): [string, number] => [r.name, r.share])
      : [],
  );

/** `scale` with `zones` (each from the lowest), the top rank `top` and the shares. */
function rebuilt(
  scale: RankScale,
  zones: readonly (readonly string[])[],
  top: string,
  shares: ReadonlyMap<string, number>,
): RankScale {
  if (scale.basis === "percentile") {
    return {
      ...scale,
      ranks: (zones[0] ?? []).map((name) => ({
        name,
        share: shares.get(name) ?? 0,
      })),
    };
  }
  return {
    ...scale,
    levels: zones.map((divisions) => ({ divisions: [...divisions] })),
    top,
  };
}

/** The form of a saved rank, before any change. */
export function rankTyped(part: ScalePart, name: string): RankTyped {
  const zone = zoneOf(part.scale, name);
  const list =
    zone === undefined ? [] : [...(zonesOf(part.scale)[zone] ?? [])].reverse();
  const at = list.indexOf(name);
  const emblem = emblemOf(part, name);
  const share = sharesOf(part.scale).get(name);
  return {
    original: name,
    name,
    share: share === undefined ? "" : numberText(share),
    zone:
      part.scale.basis === "level" && zone !== undefined ? String(zone) : "",
    color: emblem.color?.toLowerCase() ?? "",
    otherColor: "",
    dots: emblem.dots === null ? "" : String(emblem.dots),
    family: emblem.family ?? "",
    newFamily: "",
    after: at <= 0 ? AT_TOP : (list[at - 1] ?? AT_TOP),
  };
}

/**
 * The form of a new rank, with nothing else filled: above the highest, or on a level
 * scale at the head of the highest zone, below the top rank.
 */
export const newRankTyped = (scale: RankScale): RankTyped => ({
  original: "",
  name: "",
  share: "",
  zone: scale.basis === "level" ? String(scale.levels.length - 1) : "",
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
  /** 0 on a level scale, which has no shares. */
  readonly share: number;
  /** The zone it goes into; undefined for the top rank of a level scale. */
  readonly zone: number | undefined;
  readonly emblem: RankEmblem;
}

/** The rank the form gives, or its first problem; `part` is the saved scale. */
export function readRank(
  typed: RankTyped,
  part: ScalePart,
): RankRead | RankProblem {
  const p = text().import.edit.scale.problems;
  const scale = part.scale;
  const name = typed.name.trim();
  if (name === "") return { field: "name", message: p.name };
  const others = scaleNames(scale).filter((n) => n !== typed.original);
  if (others.includes(name)) {
    return { field: "name", message: p.nameTaken(name) };
  }
  let share = 0;
  if (scale.basis === "percentile") {
    const n = typedNumber(typed.share);
    if (n === undefined || n <= 0) return { field: "share", message: p.share };
    share = n;
  }
  const isTop = typed.original !== "" && typed.original === topRank(scale);
  let zone: number | undefined = 0;
  if (isTop) {
    zone = undefined;
  } else if (scale.basis === "level") {
    zone = /^\d+$/.test(typed.zone) ? Number(typed.zone) : -1;
    if (zone < 0 || zone >= scale.levels.length) {
      return { field: "zone", message: p.zone };
    }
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
  if (zone !== undefined && typed.after !== AT_TOP) {
    if (!others.includes(typed.after)) {
      return { field: "after", message: p.after };
    }
    if (zoneOf(scale, typed.after) !== zone) {
      return { field: "after", message: p.afterZone };
    }
  }
  return {
    name,
    share,
    zone,
    emblem: {
      color: color === "" ? null : color.toLowerCase(),
      dots,
      family: family === "" ? null : family,
    },
  };
}

/**
 * The scale with `rank` saved: a renamed rank keeps its emblem under the new name, and
 * the rank goes right after `typed.after` in the list of its zone, or at its head.
 */
export function withRank(
  part: ScalePart,
  typed: Pick<RankTyped, "original" | "after">,
  rank: RankRead,
): ScalePart {
  const scale = part.scale;
  const shares = sharesOf(scale);
  shares.delete(typed.original);
  shares.set(rank.name, rank.share);
  const zones = zonesOf(scale).map((z) =>
    z.filter((n) => n !== typed.original),
  );
  let top = topRank(scale) ?? "";
  if (rank.zone === undefined) {
    top = rank.name;
  } else {
    const list = [...(zones[rank.zone] ?? [])].reverse();
    const at = typed.after === AT_TOP ? 0 : list.indexOf(typed.after) + 1;
    list.splice(at, 0, rank.name);
    zones[rank.zone] = list.reverse();
  }
  const emblems = new Map(part.emblems);
  emblems.delete(typed.original);
  const { color, dots, family } = rank.emblem;
  if (color !== null || dots !== null || family !== null) {
    emblems.set(rank.name, rank.emblem);
  }
  return { scale: rebuilt(scale, zones, top, shares), emblems };
}

/** The scale without `name` and its emblem; the other shares keep their values. */
export function withoutRank(part: ScalePart, name: string): ScalePart {
  const scale = part.scale;
  const emblems = new Map(part.emblems);
  emblems.delete(name);
  const zones = zonesOf(scale).map((z) => z.filter((n) => n !== name));
  return {
    scale: rebuilt(scale, zones, topRank(scale) ?? "", sharesOf(scale)),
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

/**
 * The scale with `name` swapped with its neighbour, « up » being towards the highest.
 * On a level scale, each zone keeps its number of ranks, so a rank at the edge of its
 * zone trades places with the nearest rank of the next one; the top rank stays.
 */
export function movedRank(
  part: ScalePart,
  name: string,
  direction: "up" | "down",
): ScalePart {
  const scale = part.scale;
  const zones = zonesOf(scale);
  const order = zones.flat().reverse();
  const at = order.indexOf(name);
  const to = direction === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= order.length) return part;
  [order[at], order[to]] = [order[to] ?? name, name];
  const ladder = order.reverse();
  let start = 0;
  const moved = zones.map((zone) => {
    const next = ladder.slice(start, start + zone.length);
    start += zone.length;
    return next;
  });
  return {
    ...part,
    scale: rebuilt(scale, moved, topRank(scale) ?? "", sharesOf(scale)),
  };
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

/** The form of « Partir de zéro », as typed. */
export interface StartTyped {
  /** `percentile`, `level`, or empty before a choice. */
  readonly basis: string;
  /** The first rank of a percentile scale. */
  readonly first: string;
  /** The top rank of a level scale. */
  readonly top: string;
  /** One rank per zone of a level scale, from below level 1 upwards. */
  readonly zones: readonly string[];
}

/** An empty form for `levels` zones. */
export const startTyped = (levels: number): StartTyped => ({
  basis: "",
  first: "",
  top: "",
  zones: Array.from({ length: levels }, () => ""),
});

/**
 * The scale « Partir de zéro » gives, or its first problem: a percentile scale with one
 * rank holding the whole population, or a level scale with one rank per zone and its
 * top rank. `levels` is the number of levels of the standards, when known.
 */
export function startScale(
  typed: StartTyped,
  levels: number | undefined,
): ScalePart | RankProblem {
  const p = text().import.edit.scale.problems;
  const emblems = new Map<string, RankEmblem>();
  if (typed.basis === "percentile") {
    const name = typed.first.trim();
    if (name === "") return { field: "name", message: p.name };
    return {
      scale: {
        basis: "percentile",
        ceiling: null,
        ranks: [{ name, share: 100 }],
      },
      emblems,
    };
  }
  if (typed.basis !== "level" || levels === undefined) {
    return { field: "zone", message: p.basis };
  }
  const names = [...typed.zones, typed.top].map((n) => n.trim());
  if (typed.zones.length !== levels || names.some((n) => n === "")) {
    return { field: "name", message: p.name };
  }
  const taken = names.find((n, i) => names.indexOf(n) !== i);
  if (taken !== undefined) {
    return { field: "name", message: p.nameTaken(taken) };
  }
  return {
    scale: {
      basis: "level",
      levels: names.slice(0, -1).map((name) => ({ divisions: [name] })),
      top: names.at(-1) ?? "",
    },
    emblems,
  };
}

/** The value of a rank's zone that makes it the top rank, in « Changer de type ». */
export const TOP_ZONE = "top";

/** The form of « Changer de type », as typed: one value per rank, highest first. */
export interface SwitchTyped {
  /** The ranks, as the list shows them. */
  readonly ranks: readonly string[];
  /** Towards a level scale, a zone or `TOP_ZONE`; towards a percentile scale, a share. */
  readonly values: readonly string[];
}

/**
 * The first view of « Changer de type ». Towards a level scale, the highest rank is the
 * top rank and the others spread over the `levels` zones in ladder order, as evenly as
 * they can; towards a percentile scale, the shares are left to fill.
 */
export function switchTyped(part: ScalePart, levels: number): SwitchTyped {
  const ranks = listOrder(part.scale);
  if (part.scale.basis === "level") {
    return { ranks, values: ranks.map(() => "") };
  }
  const below = ranks.length - 1;
  const values = ranks.map((_, at) => {
    if (at === 0) return TOP_ZONE;
    // Counted from the lowest, the i-th rank goes into zone ⌊i × levels / below⌋.
    const i = below - at;
    return String(Math.floor((i * levels) / below));
  });
  return { ranks, values };
}

/**
 * The scale of the other type, or the first problem: a level scale with each rank in
 * its zone (in ladder order inside it) and one top rank, or a percentile scale with
 * each rank's share and no ceiling. Names and emblems stay.
 */
export function switchedScale(
  part: ScalePart,
  typed: SwitchTyped,
  levels: number | undefined,
): ScalePart | RankProblem {
  const p = text().import.edit.scale.problems;
  const ranks = listOrder(part.scale);
  if (
    typed.ranks.length !== ranks.length ||
    typed.ranks.some((name, i) => name !== ranks[i])
  ) {
    return { field: "name", message: p.changed };
  }
  if (part.scale.basis === "level") {
    const shares: { name: string; share: number }[] = [];
    for (const [i, name] of ranks.entries()) {
      const share = typedNumber(typed.values[i] ?? "");
      if (share === undefined || share <= 0) {
        return { field: "share", message: p.shareOf(name) };
      }
      shares.push({ name, share });
    }
    return {
      ...part,
      scale: { basis: "percentile", ceiling: null, ranks: shares.reverse() },
    };
  }
  if (levels === undefined) return { field: "zone", message: p.basis };
  const tops = ranks.filter((_, i) => typed.values[i] === TOP_ZONE);
  const top = tops[0];
  if (top === undefined || tops.length > 1) {
    return { field: "zone", message: p.oneTop };
  }
  const zones: string[][] = Array.from({ length: levels }, () => []);
  // From the lowest, so each zone lists its ranks in ladder order.
  for (const [i, name] of [...ranks.entries()].reverse()) {
    const value = typed.values[i] ?? "";
    if (value === TOP_ZONE) continue;
    const zone = /^\d+$/.test(value) ? zones[Number(value)] : undefined;
    if (zone === undefined) return { field: "zone", message: p.zone };
    zone.push(name);
  }
  const empty = zones.findIndex((zone) => zone.length === 0);
  if (empty >= 0) {
    return {
      field: "zone",
      message: p.zoneEmpty(text().import.edit.scale.zoneName(empty)),
    };
  }
  return {
    ...part,
    scale: {
      basis: "level",
      levels: zones.map((divisions) => ({ divisions })),
      top,
    },
  };
}
