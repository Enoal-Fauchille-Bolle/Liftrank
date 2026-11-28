import type { IsoDate } from "../ranking/index.ts";
import { localized } from "./language.ts";

export const BODYWEIGHT_MIN = 1;
export const BODYWEIGHT_MAX = 500;

/** Why a weight form was refused. */
export type BodyweightProblem =
  "date_invalid" | "date_future" | "weight_invalid";

/** A real calendar date written `YYYY-MM-DD`. */
export function isIsoDate(text: string): text is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

/** A date typed in a weight form: real, and not after `today`. */
export function parseBodyweightDate(
  text: string,
  today: IsoDate,
): { readonly date: IsoDate } | { readonly problem: BodyweightProblem } {
  const date = text.trim();
  if (!isIsoDate(date)) return { problem: "date_invalid" };
  return date > today ? { problem: "date_future" } : { date };
}

/**
 * A weight typed in kg, from 1 to 500 to a tenth. A comma counts as the decimal mark,
 * as a French keyboard types it when the browser does not check the field.
 */
export function parseBodyweight(text: string): number | "weight_invalid" {
  const typed = text.trim().replace(",", ".");
  if (!/^\d+(\.\d)?$/.test(typed)) return "weight_invalid";
  const kg = Number(typed);
  return kg >= BODYWEIGHT_MIN && kg <= BODYWEIGHT_MAX ? kg : "weight_invalid";
}

const kgFormat = localized(
  (locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
);
/** "68", "68,5": a weight as the messages write it. */
export const kgText = (kg: number) => kgFormat().format(kg);
