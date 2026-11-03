import type { RankingData } from "../ranking/index.ts";

/** What a source application calls an exercise, and the catalog exercise it stands for. */
export interface ExerciseName {
  /** Identifier of the source application, such as `hevy`. */
  readonly source: string;
  readonly name: string;
  readonly exercise: string;
}

/** Everything the ranking module needs except the sets and the optional conversion. */
export type ReferenceData = Omit<RankingData, "sets" | "convertAddedLoad"> & {
  /** Names used by the sources; a name missing here leaves its sets unmapped. */
  readonly exerciseNames: readonly ExerciseName[];
};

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
