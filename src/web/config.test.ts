import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "./config.ts";

describe("readConfig", () => {
  it("uses local-only defaults when nothing is set", () => {
    expect(readConfig({})).toEqual({
      host: "127.0.0.1",
      port: 3000,
      dbPath: "liftrank.db",
      examples: false,
    });
  });

  it("reads the three variables", () => {
    expect(
      readConfig({
        LIFTRANK_HOST: "0.0.0.0",
        LIFTRANK_PORT: "8080",
        LIFTRANK_DB: "/data/liftrank.db",
      }),
    ).toEqual({
      host: "0.0.0.0",
      port: 8080,
      dbPath: "/data/liftrank.db",
      examples: false,
    });
  });

  it.each(["", "0", "65536", "-1", "3000.5", "abc", "30 00", "1e3"])(
    "rejects the port %j",
    (port) => {
      expect(() => readConfig({ LIFTRANK_PORT: port })).toThrow(ConfigError);
    },
  );

  it("accepts the lowest and highest ports", () => {
    expect(readConfig({ LIFTRANK_PORT: "1" }).port).toBe(1);
    expect(readConfig({ LIFTRANK_PORT: "65535" }).port).toBe(65535);
  });

  it.each(["LIFTRANK_HOST", "LIFTRANK_DB"])("rejects an empty %s", (name) => {
    expect(() => readConfig({ [name]: "  " })).toThrow(ConfigError);
  });

  it("turns the examples on with 1 only", () => {
    expect(readConfig({ LIFTRANK_EXAMPLES: "1" }).examples).toBe(true);
    for (const value of ["", "0", "true", "yes", " 1"]) {
      expect(() => readConfig({ LIFTRANK_EXAMPLES: value })).toThrow(
        ConfigError,
      );
    }
  });
});
