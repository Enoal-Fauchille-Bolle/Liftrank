// What the conversations with the AI cost, and what is known of the models they use.
import { eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** One request the provider bills. */
export interface PaidRequest {
  readonly model: string;
  readonly purpose: (typeof t.ASSISTANT_PURPOSES)[number];
  /** In tokens. */
  readonly input: number;
  readonly output: number;
  /** In dollars, when the provider gives it. */
  readonly cost: number | null;
}

/** In dollars per million tokens. */
export interface Rates {
  readonly input: number;
  readonly output: number;
}

export interface KnownModel {
  /** The most tokens it takes, when its provider says it. */
  readonly context?: number;
  /** Typed by the user. */
  readonly rates?: Rates;
}

export function addPaidRequest(
  db: Db,
  conversation: number,
  request: PaidRequest,
): void {
  db.insert(t.assistantUsage)
    .values({ conversation, ...request })
    .run();
}

/** In the order they were made. */
export function loadPaidRequests(db: Db, conversation: number): PaidRequest[] {
  const { model, purpose, input, output, cost } = t.assistantUsage;
  return db
    .select({ model, purpose, input, output, cost })
    .from(t.assistantUsage)
    .where(eq(t.assistantUsage.conversation, conversation))
    .orderBy(t.assistantUsage.id)
    .all();
}

export function loadKnownModels(db: Db): Map<string, KnownModel> {
  return new Map(
    db
      .select()
      .from(t.assistantModels)
      .all()
      .map(({ model, context, inputRate, outputRate }) => [
        model,
        {
          ...(context === null ? {} : { context }),
          ...(inputRate === null || outputRate === null
            ? {}
            : { rates: { input: inputRate, output: outputRate } }),
        },
      ]),
  );
}

/** Keeps the context of the models a provider lists, and leaves their rates. */
export function saveModelContexts(
  db: Db,
  models: readonly { readonly id: string; readonly context?: number }[],
): void {
  const rows = models.flatMap(({ id, context }) =>
    context === undefined ? [] : [{ model: id, context }],
  );
  db.transaction((tx) => {
    for (const row of rows) {
      tx.insert(t.assistantModels)
        .values(row)
        .onConflictDoUpdate({
          target: t.assistantModels.model,
          set: { context: row.context },
        })
        .run();
    }
  });
}

/** Without `rates`, those of the model are forgotten. */
export function saveModelRates(db: Db, model: string, rates?: Rates): void {
  const set = {
    inputRate: rates?.input ?? null,
    outputRate: rates?.output ?? null,
  };
  db.insert(t.assistantModels)
    .values({ model, ...set })
    .onConflictDoUpdate({ target: t.assistantModels.model, set })
    .run();
}

/**
 * The models used so far or with rates, by name. `priced`: the provider gave the price of
 * their last request.
 */
export function usedModels(db: Db): Map<string, { readonly priced: boolean }> {
  const { model, cost, id } = t.assistantUsage;
  const used = db
    .select({ model, cost, last: sql`max(${id})` })
    .from(t.assistantUsage)
    .groupBy(model)
    .all()
    .map((row) => [row.model, { priced: row.cost !== null }] as const);
  const others = [
    ...db
      .select({ model: t.assistantConversations.model })
      .from(t.assistantConversations)
      .where(isNotNull(t.assistantConversations.model))
      .all(),
    ...db
      .select({ model: t.assistantModels.model })
      .from(t.assistantModels)
      .where(isNotNull(t.assistantModels.inputRate))
      .all(),
  ].flatMap((row) =>
    row.model === null ? [] : [[row.model, { priced: false }] as const],
  );
  // The last entry of a name wins, so the requests come last.
  return new Map(
    [...new Map([...others, ...used])].sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}
