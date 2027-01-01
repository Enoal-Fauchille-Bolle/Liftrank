import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "./client.ts";
import {
  addMessage,
  answerCard,
  deleteConversation,
  listConversations,
  loadCard,
  loadMessages,
  openConversation,
  openedConversation,
  proposeCard,
  setConversationTitle,
  startConversation,
  undoRefusal,
  type NewMessage,
} from "./conversations.ts";
import * as t from "./schema.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function emptyDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

const says = (role: NewMessage["role"], text: string): NewMessage => ({
  role,
  parts: [{ type: "text", text }],
});
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute));

describe("conversations", () => {
  it("keeps the messages in order, with the answers cut short", () => {
    const db = emptyDb();
    const id = startConversation(db, says("user", "first"), at(0));
    addMessage(db, id, { ...says("assistant", "second"), stopped: true });
    startConversation(db, says("user", "elsewhere"));
    expect(
      loadMessages(db, id).map(({ role, parts, stopped }) => ({
        role,
        parts,
        stopped,
      })),
    ).toEqual([
      { ...says("user", "first"), stopped: false },
      { ...says("assistant", "second"), stopped: true },
    ]);
  });

  it("lists the latest used first, with the title once written", () => {
    const db = emptyDb();
    const old = startConversation(db, says("user", "a"), at(0));
    const recent = startConversation(db, says("user", "b"), at(1));
    expect(listConversations(db).map((c) => c.id)).toEqual([recent, old]);
    addMessage(db, old, says("assistant", "c"), at(2));
    setConversationTitle(db, old, "Squat rank");
    expect(listConversations(db)).toEqual([
      {
        id: old,
        title: "Squat rank",
        createdAt: "2026-01-01T10:00:00Z",
        updatedAt: "2026-01-01T10:02:00Z",
        model: null,
      },
      expect.objectContaining({ id: recent, title: null }),
    ]);
  });

  it("remembers the conversation left open, or a new one", () => {
    const db = emptyDb();
    expect(openedConversation(db)).toBeUndefined();
    const first = startConversation(db, says("user", "a"));
    const second = startConversation(db, says("user", "b"));
    expect(openedConversation(db)?.id).toBe(second);
    expect(openConversation(db, first)).toBe(true);
    expect(openedConversation(db)?.id).toBe(first);
    expect(openConversation(db, 999)).toBe(false);
    expect(openedConversation(db)?.id).toBe(first);
    expect(openConversation(db)).toBe(true);
    expect(openedConversation(db)).toBeUndefined();
  });

  it("deletes a conversation with all it holds, and never reuses its number", () => {
    const db = emptyDb();
    const id = startConversation(db, says("user", "a"));
    const card = proposeCard(db, {
      conversation: id,
      kind: "bodyweight",
      change: {},
    });
    deleteConversation(db, id);
    expect(openedConversation(db)).toBeUndefined();
    expect(loadCard(db, card)).toBeUndefined();
    expect(db.select().from(t.assistantMessages).all()).toEqual([]);
    expect(addMessage(db, id, says("assistant", "late"))).toBe(false);
    expect(startConversation(db, says("user", "b"))).not.toBe(id);
  });
});

describe("cards", () => {
  it("are answered once", () => {
    const db = emptyDb();
    const conversation = startConversation(db, says("user", "a"));
    const change = { date: "2026-01-01", bodyweight: 70 };
    const id = proposeCard(db, { conversation, kind: "bodyweight", change });
    expect(loadCard(db, id)).toEqual({
      id,
      conversation,
      kind: "bodyweight",
      change,
      state: "proposed",
    });
    expect(answerCard(db, id, "approved")).toBe(true);
    expect(answerCard(db, id, "refused")).toBe(false);
    expect(loadCard(db, id)?.state).toBe("approved");
    expect(answerCard(db, 999, "approved")).toBe(false);
  });

  it("can be answered again once their refusal is undone", () => {
    const db = emptyDb();
    const conversation = startConversation(db, says("user", "a"));
    const change = { date: "2026-01-01", bodyweight: 70 };
    const id = proposeCard(db, { conversation, kind: "bodyweight", change });
    expect(undoRefusal(db, id)).toBe(false);
    answerCard(db, id, "refused");
    expect(undoRefusal(db, id)).toBe(true);
    expect(loadCard(db, id)?.state).toBe("proposed");
    answerCard(db, id, "approved");
    expect(undoRefusal(db, id)).toBe(false);
    expect(loadCard(db, id)?.state).toBe("approved");
  });
});
