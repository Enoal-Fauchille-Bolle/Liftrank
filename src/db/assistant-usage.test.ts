import { afterEach, describe, expect, it } from "vitest";
import {
  addPaidRequest,
  loadKnownModels,
  loadPaidRequests,
  saveModelContexts,
  saveModelRates,
  usedModels,
  type PaidRequest,
} from "./assistant-usage.ts";
import { openDatabase, type OpenDatabase } from "./client.ts";
import { deleteConversation, startConversation } from "./conversations.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function start() {
  const database = openDatabase(":memory:");
  open.push(database);
  const { db } = database;
  const talk = (model?: string) =>
    startConversation(
      db,
      { role: "user", parts: [{ type: "text", text: "Hi" }] },
      new Date(0),
      model,
    );
  return { db, talk };
}

const paid = (model: string, cost: number | null = null): PaidRequest => ({
  model,
  purpose: "answer",
  input: 10,
  output: 2,
  cost,
});

describe("the paid requests", () => {
  it("are kept by conversation, and go with it", () => {
    const { db, talk } = start();
    const [first, second] = [talk(), talk()];
    addPaidRequest(db, first, paid("small"));
    addPaidRequest(db, second, paid("large", 0.5));
    addPaidRequest(db, first, { ...paid("small"), purpose: "title" });
    expect(loadPaidRequests(db, first).map((r) => r.purpose)).toEqual([
      "answer",
      "title",
    ]);
    deleteConversation(db, first);
    expect(loadPaidRequests(db, first)).toEqual([]);
    expect(loadPaidRequests(db, second)).toEqual([paid("large", 0.5)]);
  });
});

describe("the known models", () => {
  it("keep their rates when the provider lists them again", () => {
    const { db } = start();
    saveModelRates(db, "small", { input: 0, output: 0.4 });
    saveModelContexts(db, [{ id: "small", context: 1000 }, { id: "large" }]);
    const rates = { input: 0, output: 0.4 };
    expect([...loadKnownModels(db)]).toEqual([
      ["small", { context: 1000, rates }],
    ]);
    saveModelRates(db, "small");
    expect(loadKnownModels(db).get("small")).toEqual({ context: 1000 });
  });

  it("are listed once used or given rates, not when only offered", () => {
    const { db, talk } = start();
    const id = talk("chosen");
    addPaidRequest(db, id, paid("routed"));
    addPaidRequest(db, id, paid("routed", 0.1));
    saveModelRates(db, "rated", { input: 1, output: 1 });
    saveModelContexts(db, [{ id: "offered", context: 1000 }]);
    expect([...usedModels(db)]).toEqual([
      ["chosen", { priced: false }],
      ["rated", { priced: false }],
      ["routed", { priced: true }],
    ]);
  });
});
