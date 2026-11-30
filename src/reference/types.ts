import type { DatedBodyweight, RankingData } from "../ranking/index.ts";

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
  /** Group the rank belongs to on charts (`Iron` for `Iron 1`), or `null` to show its own name. */
  readonly family: string | null;
}

/** Everything the ranking module needs except the sets and the optional conversion. */
export type ReferenceData = Omit<RankingData, "sets" | "convertAddedLoad"> & {
  /** Names used by the sources; a name missing here leaves its sets unmapped. */
  readonly exerciseNames: readonly ExerciseName[];
  /** Emblems by rank name; display only, the ranking never reads them. */
  readonly emblems: ReadonlyMap<string, RankEmblem>;
};

/**
 * The data of each file a load replaces, keyed like `FILES`: a missing key is a file
 * that is not loaded. `scale` carries the emblems of `scale.json` with it.
 */
export interface ReferenceParts {
  readonly exercises?: ReferenceData["exercises"];
  readonly exerciseNames?: ReferenceData["exerciseNames"];
  readonly loadRules?: ReferenceData["loadRules"];
  readonly emptyWeights?: ReferenceData["emptyWeights"];
  readonly standards?: ReferenceData["standards"];
  readonly percentileAnchors?: ReferenceData["percentileAnchors"];
  readonly scale?: Pick<ReferenceData, "scale" | "emblems">;
}

/** What a load of some reference files may save, and why the others were refused. */
export interface ReferenceUpdate {
  /** The data of each accepted file. */
  readonly accepted: ReferenceParts;
  /** The weights of an accepted `profile.json`; undefined when it was not sent or refused. */
  readonly bodyweights?: readonly DatedBodyweight[];
  /** The problems of each refused file, by file name. */
  readonly refused: ReadonlyMap<string, readonly string[]>;
}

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
