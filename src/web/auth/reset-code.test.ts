import { describe, expect, it } from "vitest";
import {
  ResetCode,
  RESET_CODE_MINUTES,
  RESET_CODE_TRIES,
} from "./reset-code.ts";

const START = Date.parse("2026-11-09T10:00:00Z");
const MINUTE = 60 * 1000;

function harness() {
  let time = START;
  let count = 0;
  const codes = ["ABCD-EFGH-JKMN", "PQRS-TUVW-XYZ2", "3456-789A-BCDE"];
  const reset = new ResetCode(
    () => time,
    () => codes[count++] ?? "FGHJ-KMNP-QRST",
  );
  return {
    reset,
    wait: (ms: number) => {
      time += ms;
    },
  };
}

describe("ResetCode", () => {
  it("knows no code before the first request", () => {
    expect(harness().reset.check("ABCD-EFGH-JKMN")).toEqual({ status: "none" });
  });

  it("creates a code valid for ten minutes", () => {
    const { reset } = harness();
    expect(reset.request()).toEqual({
      created: true,
      value: "ABCD-EFGH-JKMN",
      expiresAt: new Date(START + RESET_CODE_MINUTES * MINUTE),
    });
    expect(reset.check(" abcd efgh jkmn ")).toEqual({ status: "ok" });
  });

  it("keeps the same code and expiry when asked again", () => {
    const { reset, wait } = harness();
    const first = reset.request();
    wait(9 * MINUTE);
    expect(reset.request()).toEqual({ ...first, created: false });
  });

  it("expires at the end of its lifetime, then a request makes a new one", () => {
    const { reset, wait } = harness();
    reset.request();
    wait(RESET_CODE_MINUTES * MINUTE - 1);
    expect(reset.check("ABCD-EFGH-JKMN")).toEqual({ status: "ok" });
    wait(1);
    expect(reset.check("ABCD-EFGH-JKMN")).toEqual({ status: "expired" });
    expect(reset.request()).toMatchObject({
      created: true,
      value: "PQRS-TUVW-XYZ2",
    });
    expect(reset.check("ABCD-EFGH-JKMN")).toEqual({
      status: "wrong",
      triesLeft: RESET_CODE_TRIES - 1,
    });
  });

  it("counts down the tries, and the last wrong try cancels the code", () => {
    const { reset } = harness();
    reset.request();
    const left: number[] = [];
    for (let i = 0; i < RESET_CODE_TRIES; i++) {
      const check = reset.check("WRONG");
      if (check.status === "wrong") left.push(check.triesLeft);
    }
    expect(left).toEqual([4, 3, 2, 1, 0]);
    // Even the right code is refused once cancelled.
    expect(reset.check("ABCD-EFGH-JKMN")).toEqual({ status: "cancelled" });
    expect(reset.request()).toMatchObject({
      created: true,
      value: "PQRS-TUVW-XYZ2",
    });
  });

  it("does not count tries at an expired code", () => {
    const { reset, wait } = harness();
    reset.request();
    wait(RESET_CODE_MINUTES * MINUTE);
    for (let i = 0; i < RESET_CODE_TRIES + 1; i++) {
      expect(reset.check("WRONG")).toEqual({ status: "expired" });
    }
  });

  it("refuses a used code, and the next request makes a new one", () => {
    const { reset } = harness();
    reset.request();
    reset.consume();
    expect(reset.check("ABCD-EFGH-JKMN")).toEqual({ status: "none" });
    expect(reset.request()).toMatchObject({ created: true });
  });
});
