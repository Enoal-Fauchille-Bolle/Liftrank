import { describe, expect, it } from "vitest";
import { PASSWORD_TRIES, PasswordTries } from "./password-tries.ts";

describe("PasswordTries", () => {
  it("gives each session five tries", () => {
    const tries = new PasswordTries();
    for (let i = 0; i < PASSWORD_TRIES; i++) {
      expect(tries.take("a")).toBe(PASSWORD_TRIES - i - 1);
    }
    expect(tries.take("a")).toBeUndefined();
  });

  it("counts each session apart", () => {
    const tries = new PasswordTries();
    for (let i = 0; i < PASSWORD_TRIES; i++) tries.take("a");
    expect(tries.take("b")).toBe(PASSWORD_TRIES - 1);
  });

  it("starts again once cleared", () => {
    const tries = new PasswordTries();
    tries.take("a");
    tries.take("a");
    tries.clear("a");
    expect(tries.take("a")).toBe(PASSWORD_TRIES - 1);
  });
});
