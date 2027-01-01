// The rates of a model on the settings page: what was typed, its checks, and the rates.
import type { Rates } from "../db/assistant-usage.ts";
import { typedNumber } from "./standard-form.ts";

/** The fields of the form, as typed. */
export interface TypedRates {
  readonly model: string;
  readonly input: string;
  readonly output: string;
}

export type RatesField = "input" | "output";

/** In dollars per million tokens; far above any real one, so a slip shows. */
const MAX_RATE = 10_000;

/** The rates typed, undefined ones when both fields are empty, or the field to correct. */
export function readRates({
  input,
  output,
}: TypedRates): { readonly rates: Rates | undefined } | RatesField {
  if (input.trim() === "" && output.trim() === "") return { rates: undefined };
  const sent = typedNumber(input);
  const received = typedNumber(output);
  if (sent === undefined || sent > MAX_RATE) return "input";
  if (received === undefined || received > MAX_RATE) return "output";
  return { rates: { input: sent, output: received } };
}
