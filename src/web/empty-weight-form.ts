// The empty-weight form of the Data page: what was typed, its checks, and the weights and
// load rules it gives.
import type { LoadRule } from "../ranking/index.ts";
import { localized, text } from "./language.ts";

/** The fields of the empty-weight form, as typed. */
export interface EmptyWeightTyped {
  /** The equipment before this edit; empty for a new row. */
  readonly original: string;
  readonly equipment: string;
  readonly weight: string;
}

export type EmptyWeightField = "equipment" | "weight";

export interface EmptyWeightProblem {
  readonly field: EmptyWeightField;
  readonly message: string;
}

export interface EmptyWeight {
  readonly equipment: string;
  readonly kg: number;
}

const kgFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 3,
      useGrouping: false,
    }),
);
/** "8", "2,5": an empty weight as the screens write it, every decimal kept. */
export const emptyKgText = (kg: number) => kgFormat().format(kg);

export const NEW_EMPTY_WEIGHT: EmptyWeightTyped = {
  original: "",
  equipment: "",
  weight: "",
};

/** The form of a saved row, before any change. */
export const emptyWeightTyped = (
  equipment: string,
  kg: number,
): EmptyWeightTyped => ({
  original: equipment,
  equipment,
  weight: emptyKgText(kg),
});

/** The row the form gives, or its first problem. A comma counts as the decimal point. */
export function readEmptyWeight(
  typed: EmptyWeightTyped,
  weights: ReadonlyMap<string, number>,
): EmptyWeight | EmptyWeightProblem {
  const p = text().import.edit.weights.problems;
  const equipment = typed.equipment.trim();
  if (equipment === "")
    return { field: "equipment", message: p.equipmentEmpty };
  if (equipment !== typed.original && weights.has(equipment)) {
    return { field: "equipment", message: p.taken(equipment) };
  }
  const weight = typed.weight.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(weight)) {
    return { field: "weight", message: p.weightInvalid };
  }
  return { equipment, kg: Number(weight) };
}

/**
 * The weights with `row` saved: in place of `original`, keeping its position, or at the
 * end for a new one.
 */
export function withEmptyWeight(
  weights: ReadonlyMap<string, number>,
  original: string,
  row: EmptyWeight,
): Map<string, number> {
  if (!weights.has(original)) {
    return new Map([...weights, [row.equipment, row.kg]]);
  }
  return new Map(
    [...weights].map(([equipment, kg]): [string, number] =>
      equipment === original ? [row.equipment, row.kg] : [equipment, kg],
    ),
  );
}

/** The load rules that add the empty weight of `equipment`, with their positions. */
export function equipmentUsers(
  rules: readonly LoadRule[],
  equipment: string,
): (LoadRule & { readonly at: number })[] {
  return rules.flatMap((r, at) =>
    r.entry.kind === "add_empty_weight" && r.entry.equipment === equipment
      ? [{ ...r, at }]
      : [],
  );
}

/** The load rules with equipment `from` renamed `to`. */
export function renamedEquipment(
  rules: readonly LoadRule[],
  from: string,
  to: string,
): LoadRule[] {
  return rules.map((r) =>
    r.entry.kind === "add_empty_weight" && r.entry.equipment === from
      ? { ...r, entry: { kind: "add_empty_weight", equipment: to } }
      : r,
  );
}
