import type { RankingData } from "../ranking/index.ts";

/** What a source application calls an exercise, and the catalog exercise it stands for. */
export interface ExerciseName {
  /** Identifier of the source application, such as `hevy`. */
  readonly source: string;
  readonly name: string;
  readonly exercise: string;
}

/** How the site draws the emblem of one rank. */
export interface RankEmblem {
  /** `#rrggbb`, or `null` for a neutral disc. */
  readonly color: string | null;
  /** Dots on the disc, or `null` to count them from the number ending the rank name. */
  readonly dots: number | null;
}

/** Everything the ranking module needs except the sets and the optional conversion. */
export type ReferenceData = Omit<
  RankingData,
  "sets" | "convertAddedLoad" | "bodyweights"
> & {
  /** Kilograms, from `profile.json`. */
  readonly bodyweight: number;
  /** Names used by the sources; a name missing here leaves its sets unmapped. */
  readonly exerciseNames: readonly ExerciseName[];
  /** Emblems by rank name; display only, the ranking never reads them. */
  readonly emblems: ReadonlyMap<string, RankEmblem>;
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
