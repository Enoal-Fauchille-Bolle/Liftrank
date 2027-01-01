import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** What a reset erases, each choice holding the one before it. */
export const ERASE_CHOICES = [
  "workouts",
  "bodyweights",
  "data",
  "everything",
] as const;
export type EraseChoice = (typeof ERASE_CHOICES)[number];

export const isEraseChoice = (value: string): value is EraseChoice =>
  (ERASE_CHOICES as readonly string[]).includes(value);

/**
 * Erases the tables of `choice`, all or nothing: the sets with their ranking marks and
 * the assistant's conversations, which quote them, then the body weights, then the
 * reference data, then the account, its logins and the assistant's settings.
 */
export function eraseData(db: Db, choice: EraseChoice): void {
  const level = ERASE_CHOICES.indexOf(choice);
  db.transaction((tx) => {
    tx.delete(t.rankingMarks).run();
    tx.delete(t.sets).run();
    tx.delete(t.assistantPlace).run();
    tx.delete(t.assistantCards).run();
    tx.delete(t.assistantMessages).run();
    tx.delete(t.assistantUsage).run();
    tx.delete(t.assistantConversations).run();
    if (level >= 1) {
      tx.delete(t.bodyweights).run();
      tx.delete(t.profile).run();
    }
    if (level >= 2) {
      // Children first, because of the foreign keys.
      tx.delete(t.pendingLevelValues).run();
      tx.delete(t.pendingLevelRanks).run();
      tx.delete(t.pendingLevel).run();
      tx.delete(t.standardDraftThresholds).run();
      tx.delete(t.standardDrafts).run();
      tx.delete(t.standardThresholds).run();
      tx.delete(t.standards).run();
      tx.delete(t.exerciseNames).run();
      tx.delete(t.loadRules).run();
      tx.delete(t.exercises).run();
      tx.delete(t.emptyWeights).run();
      tx.delete(t.percentileAnchors).run();
      tx.delete(t.rankEmblems).run();
      tx.delete(t.scaleRanks).run();
      tx.delete(t.scaleDivisions).run();
      tx.delete(t.rankScale).run();
      tx.delete(t.referenceFiles).run();
      tx.delete(t.referenceNotes).run();
    }
    if (level >= 3) {
      tx.delete(t.session).run();
      tx.delete(t.user).run();
      tx.delete(t.assistantSettings).run();
      tx.delete(t.assistantModels).run();
    }
  });
}
