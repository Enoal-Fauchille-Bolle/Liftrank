// The assistant's conversations, their messages and the changes it proposes in them.
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";
import type { Tx } from "./standard-drafts.ts";

/** UTC `YYYY-MM-DDTHH:MM:SSZ`, which sorts like the time it stands for. */
const utc = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** Something of the user's data that was sent to the provider, without its content. */
const readItem = z.strictObject({
  what: z.enum([
    "ranks",
    "exercise",
    "needs",
    "sessions",
    "session",
    "bodyweights",
    "records",
    "counts",
    "catalog",
    "unknown",
  ]),
  /** The exercise. */
  name: z.string().optional(),
  /** The period, or a day alone in `from`. */
  from: z.string().optional(),
  to: z.string().optional(),
});

export type ReadItem = z.infer<typeof readItem>;

/** A chart of the app the AI chose. It is drawn from the data each time it is shown. */
const chartAsk = z.strictObject({
  kind: z.enum(["rank", "compare", "performance", "needs"]),
  /** Neither for the overall rank, or for every muscle compared. */
  exercise: z.string().optional(),
  muscle: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export type ChartAsk = z.infer<typeof chartAsk>;

const messageParts = z.array(
  z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("text"), text: z.string() }),
    z.strictObject({ type: z.literal("chart"), ask: chartAsk }),
    /** A change the AI proposed: `loadCard` gives it and its answer. */
    z.strictObject({ type: z.literal("card"), id: z.int() }),
    /** Why the provider ended the answer early. */
    z.strictObject({
      type: z.literal("cut"),
      why: z.enum(["length", "refusal"]),
    }),
    /** What was read for the answer. The AI reads again when it needs it again. */
    z.strictObject({ type: z.literal("read"), items: z.array(readItem) }),
  ]),
);

/** What a message is made of, in the order it is shown. */
export type MessagePart = z.infer<typeof messageParts>[number];

export interface Conversation {
  readonly id: number;
  /** Null until the AI has written it. */
  readonly title: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Null for that of the settings. */
  readonly model: string | null;
}

/** A change to approve, kept as a card once its message is saved. */
export interface Proposal {
  readonly kind: CardKind;
  /** Its shape is set by the kind, and checked by whoever applies it. */
  readonly change: unknown;
}

export type ProposalPart = { readonly type: "proposal" } & Proposal;

export interface NewMessage {
  readonly role: (typeof t.ASSISTANT_ROLES)[number];
  readonly parts: readonly (MessagePart | ProposalPart)[];
  /** True for an answer the user cut short. */
  readonly stopped?: boolean;
}

export interface Message extends Omit<Required<NewMessage>, "parts"> {
  readonly id: number;
  readonly parts: readonly MessagePart[];
}

export type CardKind = (typeof t.ASSISTANT_CARD_KINDS)[number];
export type CardState = (typeof t.ASSISTANT_CARD_STATES)[number];

export interface Card extends Proposal {
  readonly id: number;
  readonly conversation: number;
  readonly state: CardState;
}

/** The latest used first. */
export function listConversations(db: Db): Conversation[] {
  return db
    .select()
    .from(t.assistantConversations)
    .orderBy(
      desc(t.assistantConversations.updatedAt),
      desc(t.assistantConversations.id),
    )
    .all();
}

export function loadConversation(db: Db, id: number): Conversation | undefined {
  return db
    .select()
    .from(t.assistantConversations)
    .where(eq(t.assistantConversations.id, id))
    .get();
}

/** Starts a conversation with its first message and leaves it open. */
export function startConversation(
  db: Db,
  first: NewMessage,
  now: Date = new Date(),
  model?: string,
): number {
  return db.transaction((tx) => {
    const { id } = tx
      .insert(t.assistantConversations)
      .values({ createdAt: utc(now), updatedAt: utc(now), model })
      .returning({ id: t.assistantConversations.id })
      .get();
    writeMessage(tx, id, first);
    writePlace(tx, id);
    return id;
  });
}

/** False when the conversation is gone, deleted on another device for instance. */
export function addMessage(
  db: Db,
  conversation: number,
  message: NewMessage,
  now: Date = new Date(),
): boolean {
  return db.transaction((tx) => {
    const { changes } = tx
      .update(t.assistantConversations)
      .set({ updatedAt: utc(now) })
      .where(eq(t.assistantConversations.id, conversation))
      .run();
    if (changes === 0) return false;
    writeMessage(tx, conversation, message);
    return true;
  });
}

export function loadMessages(db: Db, conversation: number): Message[] {
  return db
    .select()
    .from(t.assistantMessages)
    .where(eq(t.assistantMessages.conversation, conversation))
    .orderBy(t.assistantMessages.id)
    .all()
    .map((row) => ({
      id: row.id,
      role: row.role,
      parts: messageParts.parse(JSON.parse(row.parts)),
      stopped: row.stopped,
    }));
}

export function setConversationTitle(
  db: Db,
  conversation: number,
  title: string,
): void {
  db.update(t.assistantConversations)
    .set({ title })
    .where(eq(t.assistantConversations.id, conversation))
    .run();
}

export function setConversationModel(
  db: Db,
  conversation: number,
  model: string,
): void {
  db.update(t.assistantConversations)
    .set({ model })
    .where(eq(t.assistantConversations.id, conversation))
    .run();
}

/** Deletes its messages and cards too; a new conversation opens next if it was open. */
export function deleteConversation(db: Db, conversation: number): void {
  db.delete(t.assistantConversations)
    .where(eq(t.assistantConversations.id, conversation))
    .run();
}

/** The conversation left open, on any device, or undefined for a new one. */
export function openedConversation(db: Db): Conversation | undefined {
  return db
    .select({
      id: t.assistantConversations.id,
      title: t.assistantConversations.title,
      createdAt: t.assistantConversations.createdAt,
      updatedAt: t.assistantConversations.updatedAt,
      model: t.assistantConversations.model,
    })
    .from(t.assistantPlace)
    .innerJoin(
      t.assistantConversations,
      eq(t.assistantPlace.conversation, t.assistantConversations.id),
    )
    .get();
}

/** Opens a conversation, or a new one without `conversation`. False when it is gone. */
export function openConversation(db: Db, conversation?: number): boolean {
  return db.transaction((tx) => {
    if (conversation !== undefined) {
      const found = tx
        .select({ id: t.assistantConversations.id })
        .from(t.assistantConversations)
        .where(eq(t.assistantConversations.id, conversation))
        .get();
      if (found === undefined) return false;
    }
    writePlace(tx, conversation ?? null);
    return true;
  });
}

export function proposeCard(
  db: Db | Tx,
  card: Proposal & { readonly conversation: number },
): number {
  return db
    .insert(t.assistantCards)
    .values({ ...card, change: JSON.stringify(card.change) })
    .returning({ id: t.assistantCards.id })
    .get().id;
}

export function loadCard(db: Db, id: number): Card | undefined {
  const row = db
    .select()
    .from(t.assistantCards)
    .where(eq(t.assistantCards.id, id))
    .get();
  return row && { ...row, change: JSON.parse(row.change) as unknown };
}

/** Answers a card: false when it is gone or has an answer. */
export function answerCard(
  db: Db | Tx,
  id: number,
  state: Exclude<CardState, "proposed">,
): boolean {
  return (
    db
      .update(t.assistantCards)
      .set({ state })
      .where(
        and(
          eq(t.assistantCards.id, id),
          eq(t.assistantCards.state, "proposed"),
        ),
      )
      .run().changes === 1
  );
}

/** Puts a refused card back to be answered: false when it was not refused. */
export function undoRefusal(db: Db, id: number): boolean {
  return (
    db
      .update(t.assistantCards)
      .set({ state: "proposed" })
      .where(
        and(eq(t.assistantCards.id, id), eq(t.assistantCards.state, "refused")),
      )
      .run().changes === 1
  );
}

function writeMessage(tx: Tx, conversation: number, message: NewMessage): void {
  const parts = message.parts.map((part): MessagePart => {
    if (part.type !== "proposal") return part;
    const { kind, change } = part;
    return {
      type: "card",
      id: proposeCard(tx, { conversation, kind, change }),
    };
  });
  tx.insert(t.assistantMessages)
    .values({
      conversation,
      role: message.role,
      parts: JSON.stringify(parts),
      stopped: message.stopped ?? false,
    })
    .run();
}

function writePlace(tx: Tx, conversation: number | null): void {
  tx.insert(t.assistantPlace)
    .values({ id: 1, conversation })
    .onConflictDoUpdate({
      target: t.assistantPlace.id,
      set: { conversation },
    })
    .run();
}
