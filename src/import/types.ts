/**
 * A set as every importer hands it over, whatever the source application. Importers
 * convert units and vocabulary, so the database and the ranking never see a source format.
 */
export interface ImportedSet {
  /** Identifier of the source application, such as `hevy`. */
  readonly source: string;
  /** Start of the session in the source's local time, written `YYYY-MM-DDTHH:MM`. */
  readonly startedAt: string;
  /** Exercise name exactly as the source writes it. */
  readonly exercise: string;
  /** Number of the set within its exercise, as the source numbers it. */
  readonly setNumber: number;
  /** Order of the set in the source file; breaks ties when ranking. */
  readonly position: number;
  readonly warmup: boolean;
  /** Kilograms, `null` when not entered. */
  readonly load: number | null;
  readonly reps: number | null;
  /** Repetitions in reserve, `null` when unknown. */
  readonly rir: number | null;
  /** Seconds. */
  readonly duration: number | null;
}

/** Raised when a source file is missing, malformed or inconsistent. */
export class ImportError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`Invalid import:\n${problems.map((p) => `- ${p}`).join("\n")}`);
    this.name = "ImportError";
    this.problems = problems;
  }
}
