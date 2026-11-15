import type { ImportReport } from "../db/sets.ts";
import type {
  Measure,
  RankLabel,
  RankingSnapshot,
  UnrankedReason,
} from "../ranking/index.ts";

const UNITS: Record<Measure, string> = { "1rm": "kg", reps: "reps", time: "s" };

function reasonText(reason: UnrankedReason): string {
  switch (reason.code) {
    case "duration_missing":
      return "duration missing";
    case "reps_missing":
      return "repetitions missing";
    case "load_missing":
      return "load missing";
    case "load_not_comparable":
      return reason.comment === null
        ? "load not comparable"
        : `load not comparable (${reason.comment})`;
    case "unknown_empty_weight":
      return `empty weight unknown for ${reason.equipment}`;
    case "added_load_unsupported":
      return "added load needs a conversion this instance does not provide";
    case "bodyweight_unknown_on_set_date":
      return "no body weight known on the day of the set";
    case "bodyweight_unknown_on_rank_date":
      return "no body weight known on this date";
    case "mapping_uncertain":
      return `standard mapping is ${reason.mapping.replace("_", " ")}`;
    case "no_standard":
      return "no strength standard";
  }
}

const rankText = (r: RankLabel) => `${r.rank} ${String(r.points)}`;
const number = (n: number) => String(Math.round(n * 10) / 10);

/** Left-aligned columns, two spaces apart, without trailing spaces. */
function table(rows: readonly (readonly string[])[]): string[] {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, i) => {
      widths[i] = Math.max(widths[i] ?? 0, cell.length);
    });
  }
  return rows.map((row) =>
    row
      .map((cell, i) => cell.padEnd(widths[i] ?? 0))
      .join("  ")
      .trimEnd(),
  );
}

/** The lines `show` prints for one snapshot. */
export function formatSnapshot(snapshot: RankingSnapshot): string[] {
  const lines = [
    `Ranking on ${snapshot.referenceDate} (sets since ${snapshot.windowStart})`,
  ];

  const overall = snapshot.rows.find((r) => r.kind === "overall");
  if (overall) {
    lines.push(
      "",
      `Overall: ${rankText(overall)} (percentile ${number(overall.percentile)})`,
    );
  }

  const muscles = snapshot.rows.flatMap((r) =>
    r.kind === "muscle"
      ? [
          [
            r.muscle,
            rankText(r),
            `percentile ${number(r.percentile)}`,
            `${String(r.exerciseCount)} exercise(s)`,
          ],
        ]
      : [],
  );
  if (muscles.length > 0) lines.push("", "Muscles", ...table(muscles));

  const ranked = snapshot.rows.flatMap((r) =>
    r.kind === "exercise"
      ? [
          [
            r.exercise,
            r.muscle,
            `${number(r.value)} ${UNITS[r.measure]}`,
            rankText(r),
            `percentile ${number(r.percentile)}`,
            `best set ${r.bestSetDate}`,
          ],
        ]
      : [],
  );
  if (ranked.length > 0) lines.push("", "Exercises", ...table(ranked));

  const unranked = snapshot.rows.flatMap((r) =>
    r.kind === "unranked_exercise"
      ? [[r.exercise, r.muscle, reasonText(r.reason)]]
      : [],
  );
  if (unranked.length > 0) lines.push("", "Not ranked", ...table(unranked));

  if (snapshot.unknownExercises.length > 0) {
    lines.push(
      "",
      "Unknown exercises (add them to exercise-names.csv or to the catalog)",
      ...snapshot.unknownExercises.map((name) => `  ${name}`),
    );
  }
  return lines;
}

/** The lines `import` prints once the sets are stored. */
export function formatImport(report: ImportReport): string[] {
  const lines = [
    `Added ${String(report.added)}, updated ${String(report.updated)}, unchanged ${String(report.unchanged)}`,
  ];
  if (report.unmapped.length > 0) {
    lines.push(
      "Names no mapping covers (they stay out of the ranking until mapped):",
      ...report.unmapped.map((u) => `  ${u.source}: ${u.name}`),
    );
  }
  return lines;
}
