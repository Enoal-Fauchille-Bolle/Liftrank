// What a conversation with the AI takes, in tokens and in dollars, and how it is written.
import type { KnownModel, PaidRequest, Rates } from "../db/assistant-usage.ts";
import { localized, text } from "./language.ts";

export interface Spending {
  /** In tokens: all the AI had in view at the last step of its last answer. */
  readonly context: number | undefined;
  /** The most the model that answers next takes, when its provider says it. */
  readonly limit: number | undefined;
  /** In tokens, over the whole conversation. */
  readonly input: number;
  readonly output: number;
  /** In dollars, without the requests of `unpriced`; undefined when none has a price. */
  readonly price: number | undefined;
  /** Where the price comes from. */
  readonly given: boolean;
  readonly estimated: boolean;
  /** The models without rates, whose provider gives no price. */
  readonly unpriced: readonly string[];
}

const MILLION = 1_000_000;

const costAt = ({ input, output }: PaidRequest, rates: Rates) =>
  (input * rates.input + output * rates.output) / MILLION;

/** The provider's own price comes first, then the rates the user typed. */
export function spendingOf(
  requests: readonly PaidRequest[],
  models: ReadonlyMap<string, KnownModel>,
  /** The one that answers next. */
  model: string | undefined,
): Spending | undefined {
  if (requests.length === 0) return undefined;
  const last = requests.findLast(({ purpose }) => purpose === "answer");
  let price: number | undefined;
  let given = false;
  let estimated = false;
  const unpriced = new Set<string>();
  for (const request of requests) {
    const rates = models.get(request.model)?.rates;
    if (request.cost !== null) {
      given = true;
      price = (price ?? 0) + request.cost;
    } else if (rates !== undefined) {
      estimated = true;
      price = (price ?? 0) + costAt(request, rates);
    } else {
      unpriced.add(request.model);
    }
  }
  const sum = (key: "input" | "output") =>
    requests.reduce((total, request) => total + request[key], 0);
  return {
    context: last && last.input + last.output,
    limit: model === undefined ? undefined : models.get(model)?.context,
    input: sum("input"),
    output: sum("output"),
    price,
    given,
    estimated,
    unpriced: [...unpriced],
  };
}

const compact = localized(
  (locale) => new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }),
);

/** "950", "14,3k", "1,05M": a number of tokens, to three digits. */
export function tokensText(tokens: number): string {
  const rounded = Number(tokens.toPrecision(3));
  if (rounded < 1000) return compact().format(rounded);
  return rounded < MILLION
    ? `${compact().format(rounded / 1000)}k`
    : `${compact().format(rounded / MILLION)}M`;
}

const percent = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: 0,
    }),
);

/** "7 %", or "< 1 %". Undefined without a limit to compare to. */
export function contextShare({
  context,
  limit,
}: Spending): { readonly text: string; readonly share: number } | undefined {
  if (context === undefined || limit === undefined) return undefined;
  const share = Math.min(context / limit, 1);
  return {
    share,
    text:
      share < 0.01 ? `< ${percent().format(0.01)}` : percent().format(share),
  };
}

const dollars = (digits: { minimum: number; maximum: number }) =>
  localized(
    (locale) =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "USD",
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: digits.minimum,
        maximumFractionDigits: digits.maximum,
      }),
  );
const price = dollars({ minimum: 2, maximum: 2 });
const rate = dollars({ minimum: 0, maximum: 10 });

/** "3 $", "0,075 $": a rate as it was typed. */
export const rateText = (value: number): string => rate().format(value);

/** "0,15 $", "environ 0,15 $", "plus de 0,15 $". Undefined without any price. */
export function priceText(spending: Spending): string | undefined {
  const p = text().assistant.usage.price;
  const { price: value, estimated, unpriced } = spending;
  if (value === undefined) return undefined;
  if (value > 0 && value < 0.01) {
    const cent = price().format(0.01);
    return unpriced.length > 0 ? undefined : p.under(cent);
  }
  const written = price().format(value);
  if (unpriced.length > 0) return p.over(written);
  return estimated ? p.about(written) : written;
}
