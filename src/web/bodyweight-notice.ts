import type { DatedBodyweight, IsoDate } from "../ranking/index.ts";

/** Sessions that no known body weight covers, so the history ranks nothing on them. */
export type UncoveredSessions =
  | {
      readonly kind: "no_weight";
      readonly from: IsoDate;
      readonly count: number;
    }
  | {
      readonly kind: "before_first";
      readonly from: IsoDate;
      readonly to: IsoDate;
      readonly count: number;
      readonly firstWeight: IsoDate;
    };

/** `sessions` oldest first; `undefined` when every session has a weight. */
export function uncoveredSessions(
  sessions: readonly IsoDate[],
  weights: readonly DatedBodyweight[],
): UncoveredSessions | undefined {
  const first = weights[0]?.date;
  if (first === undefined) {
    const from = sessions[0];
    return from === undefined
      ? undefined
      : { kind: "no_weight", from, count: sessions.length };
  }
  const before = sessions.filter((d) => d < first);
  const from = before[0];
  const to = before.at(-1);
  if (from === undefined || to === undefined) return undefined;
  return {
    kind: "before_first",
    from,
    to,
    count: before.length,
    firstWeight: first,
  };
}
