import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";
import type { SecretBox } from "./secret-box.ts";

export type AssistantProvider = (typeof t.ASSISTANT_PROVIDERS)[number];

/** How to reach the AI, as typed on the settings page. */
export interface AssistantAccess {
  readonly provider: AssistantProvider;
  /** Set for a compatible provider only. */
  readonly address?: string;
  /** Absent when the provider needs none, such as a model running at home. */
  readonly apiKey?: string;
  readonly model?: string;
}

export interface SavedAccess extends AssistantAccess {
  /** A key is saved but the secret that opens it is lost: it has to be typed again. */
  readonly keyLost: boolean;
}

export function loadAssistantAccess(
  db: Db,
  box: SecretBox,
): SavedAccess | undefined {
  const row = db.select().from(t.assistantSettings).get();
  if (row === undefined) return undefined;
  const apiKey = row.apiKey === null ? undefined : box.open(row.apiKey);
  return {
    provider: row.provider,
    ...(row.address === null ? {} : { address: row.address }),
    ...(apiKey === undefined ? {} : { apiKey }),
    ...(row.model === null ? {} : { model: row.model }),
    keyLost: row.apiKey !== null && apiKey === undefined,
  };
}

/**
 * Replaces the saved access. Another provider does not know the models the conversations
 * had chosen: they go on with that of the settings.
 */
export function saveAssistantAccess(
  db: Db,
  box: SecretBox,
  access: AssistantAccess,
): void {
  const row = {
    provider: access.provider,
    address: access.address ?? null,
    apiKey: access.apiKey === undefined ? null : box.seal(access.apiKey),
    model: access.model ?? null,
  };
  db.transaction((tx) => {
    const { provider, address } = t.assistantSettings;
    const same = tx
      .select({ provider })
      .from(t.assistantSettings)
      .where(
        and(
          eq(provider, row.provider),
          row.address === null ? isNull(address) : eq(address, row.address),
        ),
      )
      .get();
    if (same === undefined) {
      tx.update(t.assistantConversations).set({ model: null }).run();
    }
    tx.insert(t.assistantSettings)
      .values({ id: 1, ...row })
      .onConflictDoUpdate({ target: t.assistantSettings.id, set: row })
      .run();
  });
}

/** The model of new conversations. Leaves the key as it is, even when it cannot be opened. */
export function saveAssistantModel(db: Db, model: string): void {
  db.update(t.assistantSettings).set({ model }).run();
}

export function deleteAssistantAccess(db: Db): void {
  db.delete(t.assistantSettings).run();
}
