import { describe, expect, it } from "vitest";
import type { SavedAccess } from "../db/assistant-settings.ts";
import { keyEnd, parseAddress, readAccessForm } from "./assistant-form.ts";

const read = (fields: Record<string, string>, saved?: SavedAccess) =>
  readAccessForm(new Map(Object.entries(fields)), saved);

const SAVED: SavedAccess = {
  provider: "compatible",
  address: "https://ai.example/v1",
  apiKey: "saved-key",
  model: "picked",
  keyLost: false,
};

describe("the access form of the assistant", () => {
  it("takes a provider and its key, with the balanced model", () => {
    expect(read({ provider: "anthropic", key: " new-key " })).toEqual({
      status: "ok",
      access: {
        provider: "anthropic",
        apiKey: "new-key",
        model: "claude-sonnet-5-6",
      },
    });
  });

  it("drops an address typed for another provider", () => {
    expect(
      read({ provider: "openai", key: "k", address: "https://ai.example" }),
    ).toMatchObject({
      access: { provider: "openai", model: "gpt-6.2-sol" },
    });
    expect(
      read({ provider: "openai", key: "k", address: "https://ai.example" }),
    ).not.toHaveProperty("access.address");
  });

  it("keeps the saved key and model when neither place changes", () => {
    expect(
      read(
        { provider: "compatible", address: "https://ai.example/v1/", key: "" },
        SAVED,
      ),
    ).toEqual({
      status: "ok",
      access: {
        provider: "compatible",
        address: "https://ai.example/v1",
        apiKey: "saved-key",
        model: "picked",
      },
    });
  });

  it("asks for the key again when it would go somewhere else", () => {
    for (const fields of [
      { provider: "compatible", address: "https://other.example/v1" },
      { provider: "openai" },
    ]) {
      expect(read(fields, SAVED)).toMatchObject({
        status: "refused",
        problem: { field: "key", reason: "missing" },
      });
    }
  });

  it("takes no key only for a compatible provider that needs none", () => {
    const address = "http://192.168.1.20:11434/v1";
    expect(
      read({ provider: "compatible", address, "no-key": "on" }, SAVED),
    ).toEqual({ status: "ok", access: { provider: "compatible", address } });
    expect(read({ provider: "openai", "no-key": "on" })).toMatchObject({
      problem: { field: "key", reason: "missing" },
    });
  });

  it("refuses what it cannot use", () => {
    expect(read({ key: "k" })).toMatchObject({
      problem: { field: "provider" },
    });
    expect(
      read({ provider: "compatible", address: "ai.example", key: "k" }),
    ).toMatchObject({ problem: { field: "address" } });
    expect(read({ provider: "openai", key: "clé à moi" })).toMatchObject({
      problem: { field: "key", reason: "invalid" },
    });
  });
});

describe("parseAddress", () => {
  it("takes web addresses only, without a login or a query", () => {
    expect(parseAddress(" http://localhost:11434/v1/ ")).toBe(
      "http://localhost:11434/v1",
    );
    for (const typed of [
      "",
      "file:///etc/passwd",
      "https://me:secret@ai.example",
      "https://ai.example/v1?key=1",
      "https://ai.example/#top",
    ]) {
      expect(parseAddress(typed)).toBeUndefined();
    }
  });
});

describe("keyEnd", () => {
  it("shows four characters of a long key, none of a short one", () => {
    expect(keyEnd("sk-0123456789abcd")).toBe("abcd");
    expect(keyEnd("short")).toBeUndefined();
  });
});
