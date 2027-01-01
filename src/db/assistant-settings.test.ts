import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  deleteAssistantAccess,
  loadAssistantAccess,
  saveAssistantAccess,
} from "./assistant-settings.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { loadConversation, startConversation } from "./conversations.ts";
import * as t from "./schema.ts";
import { SecretBox, secretPathOf } from "./secret-box.ts";

const open: OpenDatabase[] = [];
const folders: string[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

function emptyDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

function secretPath(): string {
  const folder = mkdtempSync(join(tmpdir(), "liftrank-"));
  folders.push(folder);
  return secretPathOf(join(folder, "liftrank.db"));
}

describe("SecretBox", () => {
  it("opens what it sealed, also after a restart", () => {
    const path = secretPath();
    const sealed = new SecretBox(path).seal("clé-secrète");
    expect(new SecretBox(path).open(sealed)).toBe("clé-secrète");
    expect(sealed.includes("secr")).toBe(false);
  });

  it("creates the secret with the first seal, for its owner only", () => {
    const path = secretPath();
    const box = new SecretBox(path);
    expect(box.open(Buffer.alloc(40))).toBeUndefined();
    expect(existsSync(path)).toBe(false);
    const first = box.seal("one");
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(readdirSync(join(path, ".."))).toEqual(["liftrank.db.key"]);
    box.seal("two");
    expect(box.open(first)).toBe("one");
  });

  it("opens nothing with a lost, replaced or damaged secret", () => {
    const path = secretPath();
    const sealed = new SecretBox(path).seal("text");
    rmSync(path);
    expect(new SecretBox(path).open(sealed)).toBeUndefined();
    writeFileSync(path, "short");
    expect(new SecretBox(path).open(sealed)).toBeUndefined();
    new SecretBox(path).seal("other");
    expect(new SecretBox(path).open(sealed)).toBeUndefined();
  });

  it("refuses an altered text", () => {
    const box = new SecretBox();
    const sealed = box.seal("text");
    sealed.writeUInt8(
      sealed.readUInt8(sealed.length - 1) ^ 1,
      sealed.length - 1,
    );
    expect(box.open(sealed)).toBeUndefined();
    expect(box.open(Buffer.alloc(3))).toBeUndefined();
  });
});

describe("assistant access", () => {
  it("is absent until saved, then replaced, then deleted", () => {
    const db = emptyDb();
    const box = new SecretBox();
    expect(loadAssistantAccess(db, box)).toBeUndefined();
    saveAssistantAccess(db, box, {
      provider: "compatible",
      address: "http://localhost:11434/v1",
      apiKey: "first",
      model: "small",
    });
    expect(loadAssistantAccess(db, box)).toEqual({
      provider: "compatible",
      address: "http://localhost:11434/v1",
      apiKey: "first",
      model: "small",
      keyLost: false,
    });
    saveAssistantAccess(db, box, { provider: "anthropic", apiKey: "second" });
    expect(loadAssistantAccess(db, box)).toEqual({
      provider: "anthropic",
      apiKey: "second",
      keyLost: false,
    });
    deleteAssistantAccess(db);
    expect(loadAssistantAccess(db, box)).toBeUndefined();
  });

  it("keeps the key encrypted in the database", () => {
    const db = emptyDb();
    saveAssistantAccess(db, new SecretBox(), {
      provider: "anthropic",
      apiKey: "clear-api-key",
    });
    expect(db.$client.serialize().includes("clear-api-key")).toBe(false);
  });

  it("says when the key cannot be read any more", () => {
    const db = emptyDb();
    saveAssistantAccess(db, new SecretBox(), {
      provider: "anthropic",
      apiKey: "key",
    });
    expect(loadAssistantAccess(db, new SecretBox())).toEqual({
      provider: "anthropic",
      keyLost: true,
    });
  });

  it("does not call a missing key lost", () => {
    const db = emptyDb();
    const box = new SecretBox();
    saveAssistantAccess(db, box, {
      provider: "compatible",
      address: "http://localhost:11434/v1",
    });
    expect(loadAssistantAccess(db, box)?.keyLost).toBe(false);
  });

  it("ties the address to compatible providers", () => {
    const db = emptyDb();
    const insert =
      (provider: "openai" | "compatible", address?: string) => () =>
        db.insert(t.assistantSettings).values({ provider, address }).run();
    expect(insert("openai", "https://elsewhere.example")).toThrow();
    expect(insert("compatible")).toThrow();
  });
});

describe("the models of the conversations", () => {
  const question = {
    role: "user",
    parts: [{ type: "text", text: "a" }],
  } as const;

  it("are kept with the same provider, and left to the settings with another", () => {
    const db = emptyDb();
    const box = new SecretBox();
    const home = { provider: "compatible", address: "http://a/v1" } as const;
    saveAssistantAccess(db, box, home);
    const id = startConversation(db, question, new Date(), "large");
    const model = () => loadConversation(db, id)?.model;
    saveAssistantAccess(db, box, { ...home, apiKey: "new", model: "small" });
    expect(model()).toBe("large");
    saveAssistantAccess(db, box, { ...home, address: "http://b/v1" });
    expect(model()).toBeNull();
  });

  it("are left to the settings once the access was deleted", () => {
    const db = emptyDb();
    const box = new SecretBox();
    saveAssistantAccess(db, box, { provider: "anthropic", apiKey: "a" });
    const id = startConversation(db, question, new Date(), "large");
    deleteAssistantAccess(db);
    saveAssistantAccess(db, box, { provider: "openai", apiKey: "b" });
    expect(loadConversation(db, id)?.model).toBeNull();
  });
});
