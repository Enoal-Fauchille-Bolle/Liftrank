import { saveAssistantAccess } from "../db/assistant-settings.ts";
import { addPaidRequest, saveModelRates } from "../db/assistant-usage.ts";
import type { Db } from "../db/client.ts";
import { proposeCard, startConversation } from "../db/conversations.ts";
import { saveReferenceData } from "../db/reference.ts";
import * as t from "../db/schema.ts";
import { SecretBox } from "../db/secret-box.ts";
import { importSets } from "../db/sets.ts";
import { writePendingLevel } from "../db/pending-level.ts";
import { saveStandardDraft } from "../db/standard-drafts.ts";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { createSession } from "../web/auth/sessions.ts";
import { EXAMPLES_DIR } from "./paths.ts";

/** Puts at least one row in every table, from the examples. */
export function fillEveryTable(db: Db): void {
  saveReferenceData(db, readReferenceFiles(EXAMPLES_DIR));
  importSets(db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  db.insert(t.rankingMarks)
    .values({ kind: "muscle", name: "Chest", counted: false })
    .run();
  db.insert(t.bodyweights).values({ date: "2025-01-01", bodyweight: 70 }).run();
  db.insert(t.profile).values({ id: 1, bodyweight: 70 }).run();
  // The example scale is a percentile one, which has no divisions.
  db.insert(t.scaleDivisions)
    .values({ level: 1, position: 1, name: "Level 1" })
    .run();
  saveStandardDraft(db, "squat", [
    { bodyweight: 80, thresholds: [60, 90, 120, 150, 180] },
  ]);
  writePendingLevel(db, {
    levels: 5,
    percentile: 99,
    values: [{ standard: "squat", draft: true, bodyweight: 80, value: 200 }],
    ranks: ["Elite"],
  });
  db.insert(t.referenceNotes)
    .values({
      file: "exercises.csv",
      rowKey: "Bench Press",
      field: "muscle",
      kind: "changed",
      original: "Chest",
    })
    .run();
  db.insert(t.user)
    .values({
      id: 1,
      username: "me",
      passwordHash: "hash",
      createdAt: "2026-01-01T10:00",
    })
    .run();
  createSession(db);
  saveAssistantAccess(db, new SecretBox(), {
    provider: "anthropic",
    apiKey: "example-key",
  });
  const conversation = startConversation(db, {
    role: "user",
    parts: [{ type: "text", text: "Which rank is my squat?" }],
  });
  addPaidRequest(db, conversation, {
    model: "small",
    purpose: "answer",
    input: 15,
    output: 7,
    cost: null,
  });
  saveModelRates(db, "small", { input: 3, output: 15 });
  proposeCard(db, {
    conversation,
    kind: "bodyweight",
    change: { date: "2025-02-01", bodyweight: 71 },
  });
}
