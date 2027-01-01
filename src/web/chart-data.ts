/**
 * What the history and exercise pages hand to the chart script, as JSON. Shared by the
 * server, which writes it, and by `client/chart.ts`, which reads it. Lists hold indexes
 * into the other lists, so the many points of a long history stay small.
 */
export interface ChartData {
  /** Interface text for the session box; `{n}`-style holes are filled by the script. */
  readonly labels: TipLabels;
  /** Rank names from the lowest to the highest. */
  readonly ladder: readonly string[];
  /** Colour of each rank of `ladder`. */
  readonly colors: readonly string[];
  /** Session dates, written for display. */
  readonly dates: readonly string[];
  readonly muscles: readonly string[];
  /** Exercise name, then the index of its muscle, or -1 when it has none. */
  readonly exercises: readonly (readonly [string, number])[];
  /** For each date of `dates`: the index of each exercise done, then its sets. */
  readonly sessions: readonly (readonly (readonly [number, number])[])[];
  /**
   * Exercise page only, where the box lists sets instead of exercises: for each date of
   * `dates`, the working sets as the page writes them.
   */
  readonly sets?: readonly (readonly string[])[];
  /**
   * Exercise page only: for each date of `dates`, the index in `sets` of the set that
   * earned the session's rank and the colour of that rank, or null when none did.
   */
  readonly best?: readonly (readonly [number, string] | null)[];
  /**
   * Performance chart only, which has no rank: for each point of the curve, its value,
   * already written by the server.
   */
  readonly scores?: readonly string[];
  /**
   * The change since the previous session, for each point of a performance chart, or for
   * the first point alone of a rank chart that does not start at the first session.
   */
  readonly changes?: readonly ChartChange[];
  /**
   * History page only: for each date of `dates`, the address of its session page, or
   * null for a session still to come.
   */
  readonly links?: readonly (string | null)[];
  /** The overall curve first, then one per muscle, in the order of the page. */
  readonly curves: readonly ChartCurve[];
}

export interface ChartCurve {
  /** Index into `muscles`, or -1 for the overall rank. */
  readonly muscle: number;
  /** History page, muscle curves: the id of the muscle's line on the session page. */
  readonly anchor?: string;
  /** One per session: index into `dates`, index into `ladder`, then the points. */
  readonly points: readonly (readonly [number, number, number])[];
  /**
   * History page: for each point, the points each exercise brought since the previous
   * one, as an index into `exercises`, the points, then why it moved.
   */
  readonly shares?: readonly (readonly (readonly [
    number,
    number,
    ShareCause,
  ])[])[];
}

/**
 * Why an exercise moved a rank between two sessions: it entered or left the window, its
 * best set got better or worse, or only the body weight (so its thresholds) changed.
 */
export type ShareCause = "new" | "left" | "better" | "worse" | "weight";

/** A change since the previous session: its text and its colour in the box. */
export interface ChartChange {
  readonly text: string;
  readonly trend: "up" | "down" | "same";
}

export interface TipLabels {
  /** Singular then plural, French style: 0 and 1 take the singular. */
  readonly sets: readonly [string, string];
  readonly exercises: readonly [string, string];
  readonly score: string;
  readonly exercise: string;
  readonly gain: string;
  readonly loss: string;
  readonly same: string;
  readonly rankUp: string;
  readonly rankDown: string;
  readonly first: string;
  readonly none: string;
  readonly more: readonly [string, string];
  /** An exercise line followed by the points it brought: `{line}`, `{share}`. */
  readonly withShare: string;
  /** Said of an exercise that entered the ranking with this session. */
  readonly fresh: string;
  /** Why an exercise not done that day still moved the rank. */
  readonly causes: Readonly<Record<Exclude<ShareCause, "new">, string>>;
  /** Last line of the box when its session page can be opened, by the input in use. */
  readonly open: {
    readonly mouse: string;
    readonly touch: string;
    readonly key: string;
  };
}

/**
 * What the chart of the performance each rank needs hands to the chart script: one
 * entry per column, its texts already written by the server.
 */
export interface NeededTipData {
  readonly columns: readonly {
    readonly rank: string;
    readonly color: string;
    /** "From 78.7 kg", absent for a rank no performance reaches. */
    readonly start?: string;
    /** "+42.8 kg" or "Reached", absent without a current performance. */
    readonly gap?: { readonly text: string; readonly up: boolean };
  }[];
  /** Column shown first from the keyboard: the current rank, else the first. */
  readonly current: number;
  /** Last line of the box when a column presses its rank's button, by the input in use. */
  readonly press?: {
    readonly mouse: string;
    readonly touch: string;
    readonly key: string;
  };
}

/** By the input in use, as the last line of a box. */
interface ByInput {
  readonly mouse: string;
  readonly touch: string;
  readonly key: string;
}

/**
 * What the "Compare" charts of the history page hand to the chart script: one group
 * per view, "Muscles" first, then one per muscle, in the order of the page.
 */
export interface CompareData {
  /** Rank names from the lowest to the highest. */
  readonly ladder: readonly string[];
  /** Session dates, written for display. */
  readonly dates: readonly string[];
  /** "{rank} · {points}", the top rank going alone. */
  readonly score: string;
  /** Last line of the box when the line opens something. */
  readonly open: { readonly exercise: ByInput; readonly muscle: ByInput };
  readonly groups: readonly (readonly CompareLine[])[];
}

/** One line of a "Compare" chart, in drawing order. */
export interface CompareLine {
  readonly name: string;
  /** An exercise line: the address of its page. */
  readonly href?: string;
  /** A muscle line of "Muscles": the index of that muscle's group. */
  readonly group?: number;
  /** One per session: index into `dates`, index into `ladder`, then the points. */
  readonly points: readonly (readonly [number, number, number])[];
}
