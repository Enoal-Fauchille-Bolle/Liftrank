import { describe, expect, it } from "vitest";
import { uncoveredSessions } from "./bodyweight-notice.ts";

const weight = (date: string) => ({ date, bodyweight: 70 });

describe("uncoveredSessions", () => {
  it("lists the sessions before the first weight", () => {
    expect(
      uncoveredSessions(
        ["2026-01-01", "2026-01-05", "2026-01-10"],
        [weight("2026-01-10")],
      ),
    ).toEqual({
      kind: "before_first",
      from: "2026-01-01",
      to: "2026-01-05",
      count: 2,
      firstWeight: "2026-01-10",
    });
  });

  it("says when no weight is known at all, and nothing when all are covered", () => {
    expect(uncoveredSessions(["2026-01-01"], [])).toEqual({
      kind: "no_weight",
      from: "2026-01-01",
      count: 1,
    });
    expect(uncoveredSessions([], [])).toBeUndefined();
    expect(
      uncoveredSessions(["2026-01-10"], [weight("2026-01-10")]),
    ).toBeUndefined();
  });
});
