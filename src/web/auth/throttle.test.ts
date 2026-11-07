import { describe, expect, it } from "vitest";
import { LoginThrottle } from "./throttle.ts";

function setup() {
  let time = 1_000_000;
  const throttle = new LoginThrottle(() => time);
  return {
    throttle,
    wait: (seconds: number) => {
      time += seconds * 1000;
    },
    fail: (times: number) => {
      for (let i = 0; i < times; i++) throttle.recordFailure();
    },
  };
}

describe("LoginThrottle", () => {
  it("allows five failures with no wait", () => {
    const { throttle, fail } = setup();
    fail(4);
    expect(throttle.retryAfterSeconds()).toBe(0);
    fail(1);
    expect(throttle.retryAfterSeconds()).toBe(60);
  });

  it("waits 1 minute, then 5, then 15, and stays at 15", () => {
    const { throttle, wait, fail } = setup();
    fail(5);
    expect(throttle.retryAfterSeconds()).toBe(60);
    wait(60);
    expect(throttle.retryAfterSeconds()).toBe(0);
    fail(1);
    expect(throttle.retryAfterSeconds()).toBe(300);
    wait(300);
    fail(1);
    expect(throttle.retryAfterSeconds()).toBe(900);
    wait(900);
    fail(1);
    expect(throttle.retryAfterSeconds()).toBe(900);
  });

  it("counts down as time passes", () => {
    const { throttle, wait, fail } = setup();
    fail(5);
    wait(45);
    expect(throttle.retryAfterSeconds()).toBe(15);
    wait(14.5);
    expect(throttle.retryAfterSeconds()).toBe(1);
  });

  it("starts again from zero after a successful login", () => {
    const { throttle, wait, fail } = setup();
    fail(6);
    wait(300);
    throttle.recordSuccess();
    expect(throttle.retryAfterSeconds()).toBe(0);
    fail(4);
    expect(throttle.retryAfterSeconds()).toBe(0);
    fail(1);
    expect(throttle.retryAfterSeconds()).toBe(60);
  });
});
