import { describe, expect, it } from "vitest";
import type { KnownModel, PaidRequest } from "../db/assistant-usage.ts";
import {
  contextShare,
  priceText,
  spendingOf,
  tokensText,
} from "./assistant-cost.ts";

const request = (more: Partial<PaidRequest> = {}): PaidRequest => ({
  model: "small",
  purpose: "answer",
  input: 10_000,
  output: 1000,
  cost: null,
  ...more,
});
/** 10,000 tokens sent at 3 $ and 1000 received at 15 $: 0.045 $. */
const rated = new Map<string, KnownModel>([
  ["small", { context: 200_000, rates: { input: 3, output: 15 } }],
]);
const none = new Map<string, KnownModel>();
/** Without the no-break spaces of the French numbers. */
const plain = (written: string | undefined) => written?.replace(/\s/g, " ");

function spending(
  requests: readonly PaidRequest[],
  models: ReadonlyMap<string, KnownModel> = rated,
) {
  const found = spendingOf(requests, models, "small");
  if (found === undefined) throw new Error("nothing was spent");
  return found;
}

describe("spendingOf", () => {
  it("knows nothing of a conversation without a count", () => {
    expect(spendingOf([], rated, "small")).toBeUndefined();
  });

  it("adds every request, but takes the context of the last answer", () => {
    const found = spending([
      request(),
      request({ input: 14_000, output: 300 }),
      request({ purpose: "title", input: 500, output: 10 }),
    ]);
    expect(found).toMatchObject({
      context: 14_300,
      limit: 200_000,
      input: 24_500,
      output: 1310,
    });
  });

  it("puts the price of the provider before the typed rates", () => {
    const given = spending([request({ cost: 0.5 })]);
    expect(given).toMatchObject({ price: 0.5, given: true, estimated: false });
    expect(plain(priceText(given))).toBe("0,50 $");
    const mixed = spending([request({ cost: 0.5 }), request()]);
    expect(mixed.price).toBeCloseTo(0.545);
    expect(plain(priceText(mixed))).toMatch(/^environ 0,5[45] \$$/);
  });

  it("names the models it has no price for", () => {
    const some = spending([request(), request({ model: "large" })]);
    expect(some.unpriced).toEqual(["large"]);
    expect(plain(priceText(some))).toMatch(/^plus de 0,0[45] \$$/);
    const all = spending([request()], none);
    expect(all).toMatchObject({ price: undefined, unpriced: ["small"] });
    expect(priceText(all)).toBeUndefined();
  });

  it("tells a small price from a free one", () => {
    const small = spending([request({ cost: 0.002 })]);
    expect(plain(priceText(small))).toBe("moins de 0,01 $");
    const free = spending([request({ cost: 0 })]);
    expect(plain(priceText(free))).toBe("0,00 $");
  });
});

describe("contextShare", () => {
  it("needs a limit, and never says nothing was used", () => {
    expect(contextShare(spending([request()], none))).toBeUndefined();
    expect(plain(contextShare(spending([request()]))?.text)).toBe("6 %");
    const little = contextShare(spending([request({ input: 100, output: 1 })]));
    expect(plain(little?.text)).toBe("< 1 %");
  });
});

describe("tokensText", () => {
  it.each([
    [0, "0"],
    [950, "950"],
    [999.6, "1k"],
    [14_287, "14,3k"],
    [200_000, "200k"],
    [999_950, "1M"],
    [1_048_576, "1,05M"],
  ])("writes %d as %s", (tokens, written) => {
    expect(tokensText(tokens)).toBe(written);
  });
});
