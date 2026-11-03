import type { RankingData } from "../ranking/index.ts";

/** Everything the ranking module needs except the sets and the optional conversion. */
export type ReferenceData = Omit<RankingData, "sets" | "convertAddedLoad">;

/** Raised when a reference file is missing, malformed or inconsistent. */
export class ReferenceDataError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      `Invalid reference data:\n${problems.map((p) => `- ${p}`).join("\n")}`,
    );
    this.name = "ReferenceDataError";
    this.problems = problems;
  }
}
