import { describe, expect, it } from "vitest";
import { SetupCode } from "./setup-code.ts";

describe("SetupCode", () => {
  it("makes three groups of four readable characters", () => {
    expect(new SetupCode().value).toMatch(
      /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/,
    );
  });

  it("makes a different code each time", () => {
    expect(new SetupCode().value).not.toBe(new SetupCode().value);
  });

  it("accepts its own code, in any case and with spaces or no dashes", () => {
    const code = new SetupCode("ABCD-EFGH-JKMN");
    expect(code.matches("ABCD-EFGH-JKMN")).toBe(true);
    expect(code.matches("  abcd-efgh-jkmn ")).toBe(true);
    expect(code.matches("ABCDEFGHJKMN")).toBe(true);
  });

  it("renews into a new code and refuses the old one", () => {
    const code = new SetupCode("ABCD-EFGH-JKMN");
    const renewed = code.renew();
    expect(renewed).not.toBe("ABCD-EFGH-JKMN");
    expect(code.value).toBe(renewed);
    expect(code.matches("ABCD-EFGH-JKMN")).toBe(false);
    expect(code.matches(renewed)).toBe(true);
  });

  it.each(["", "ABCD-EFGH-JKMP", "ABCD-EFGH", "ABCD-EFGH-JKMN-QRST"])(
    "refuses %j",
    (input) => {
      expect(new SetupCode("ABCD-EFGH-JKMN").matches(input)).toBe(false);
    },
  );
});
