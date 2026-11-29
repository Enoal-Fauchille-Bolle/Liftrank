import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LIFTRANK_APPLICATION_ID, openDatabase } from "./client.ts";

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

describe("openDatabase", () => {
  it("writes the Liftrank application id in the file header", () => {
    const folder = mkdtempSync(join(tmpdir(), "liftrank-"));
    folders.push(folder);
    const path = join(folder, "liftrank.db");
    openDatabase(path).close();
    expect(readFileSync(path).readInt32BE(68)).toBe(LIFTRANK_APPLICATION_ID);
    expect(readFileSync(path).toString("latin1", 68, 72)).toBe("LFRK");
  });
});
