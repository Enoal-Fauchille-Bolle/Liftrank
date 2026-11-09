# Data formats

The ranking module in `src/ranking/` reads no file. It receives the data below as values (`RankingData` in `src/ranking/types.ts`) and returns ranks. Dates are ISO calendar dates (`YYYY-MM-DD`), loads are in kilograms and durations in seconds.

## Reference files

An instance describes its reference data in one directory. The loader in `src/reference/` reads it, checks it and stores it in the database in a single transaction. A new load replaces the previous reference data. The `examples/` directory holds an invented set to copy. The copy, usually named `data/`, is ignored by git, so real values such as body weight stay out of commits.

| File                      | Format | Content                                                                  |
| ------------------------- | ------ | ------------------------------------------------------------------------ |
| `exercises.csv`           | CSV    | Columns `name`, `muscle`, `standard`, `measure`, `mapping`.              |
| `exercise-names.csv`      | CSV    | Columns `source`, `name`, `exercise`. Optional.                          |
| `load-rules.csv`          | CSV    | Columns `exercise`, `from`, `until`, `entry`, `equipment`, `comment`.    |
| `empty-weights.csv`       | CSV    | Columns `equipment`, `weight_kg`.                                        |
| `thresholds.csv`          | CSV    | Columns `standard`, `bodyweight`, then `level_1` to `level_n`. Optional. |
| `percentile-anchors.json` | JSON   | List of `n + 1` percentiles, from 0 to 100. Optional.                    |
| `scale.json`              | JSON   | Rank scale, see [Rank scale](#rank-scale).                               |
| `profile.json`            | JSON   | `{ "bodyweight": 70 }`, in kilograms.                                    |

- **Cells**: an empty cell means a missing value, and `0` is a value. `until` empty means open-ended, `measure` empty means cardio, `standard` empty means no standard applies.
- **Columns**: the header must list exactly the columns above, in any order. An unknown, missing or repeated column is an error.
- **Standards**: `level_1` is the lowest level. The number of levels `n` comes from the header and is the same for the whole file. Each standard needs at least two body weights. The two optional files come together, because the anchors depend on the number of levels. Without them, no exercise is ranked.
- **Exercise names**: one row per name a source application uses, with the catalog exercise it stands for. The same name may appear for two sources, but not twice for one. Without the file, every name is reported as unmapped.
- **Errors**: every problem is reported with its file and line, and nothing is stored while one remains.

## Exercises

One entry per exercise, keyed by its name.

| Field      | Meaning                                                                         |
| ---------- | ------------------------------------------------------------------------------- |
| `name`     | Name used by the sets.                                                          |
| `muscle`   | Muscle group whose rank the exercise counts towards.                            |
| `standard` | Key into the standards; empty when no standard applies.                         |
| `measure`  | `1rm`, `reps` or `time`; `null` for cardio, which is tracked but never ranked.  |
| `mapping`  | Match with the standard: `exact`, `close`, `to_verify`, `to_confirm` or `none`. |

An exercise whose standard is missing stays unranked. Its reason is `mapping_uncertain` for `close`, `to_verify` and `to_confirm`, and `no_standard` otherwise.

## Sets

Sets are listed in recording order, because a tie keeps the first set.

| Field      | Meaning                               |
| ---------- | ------------------------------------- |
| `date`     | Session date.                         |
| `exercise` | Exercise name.                        |
| `load`     | Load as entered, or `null`.           |
| `reps`     | Repetitions, or `null`.               |
| `rir`      | Repetitions in reserve, or `null`.    |
| `duration` | Seconds held, or `null`.              |
| `warmup`   | Warm-up sets are ignored for ranking. |

A repetition count or a duration of 0 counts as missing. A load of 0 counts as entered.

## Stored sets

Every importer hands over sets in one shape, whatever the source application, and the database stores them as they come.

| Field                             | Meaning                                                          |
| --------------------------------- | ---------------------------------------------------------------- |
| `source`                          | Source application, such as `hevy`.                              |
| `startedAt`                       | Start of the session in local time, written `YYYY-MM-DDTHH:MM`.  |
| `exercise`                        | Exercise name exactly as the source writes it.                   |
| `setNumber`                       | Number of the set within its exercise, as the source numbers it. |
| `position`                        | Order in the source file, which breaks ties when ranking.        |
| `warmup`                          | Warm-up sets are ignored for ranking.                            |
| `load`, `reps`, `rir`, `duration` | As in the table above, `null` when not entered.                  |

- **Identity**: a set is identified by its source, session start, exercise and set number. An export that overlaps an earlier one adds only the sets it brings. When a stored set comes back with other values, the newest import replaces it.
- **Report**: an import returns how many sets were added, updated and unchanged, and the names that no row of `exercise-names.csv` maps and the catalog does not contain.
- **Mapping**: names are mapped to the catalog when the sets are read, so editing `exercise-names.csv` applies to sets already imported. A name without a mapping passes through unchanged, and the ranking lists it among the unknown exercises.

## Hevy export

The importer reads the French CSV export, where dates look like `1 nov. 2026, 11:26`. It requires the columns below and ignores the others, such as the title, the notes, the distance and the superset.

| Column                                  | Stored as                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `start_time`                            | Session start.                                                                |
| `exercise_title`                        | Exercise name.                                                                |
| `set_index`                             | Set number, counted from 0.                                                   |
| `set_type`                              | `warmup` marks a warm-up. `normal`, `failure` and `dropset` are working sets. |
| `weight_kg`, `reps`, `duration_seconds` | Load, repetitions and duration. An empty cell is missing, and `0` is a value. |
| `rpe`                                   | Repetitions in reserve, equal to `10 − RPE`, as in [methods.md](methods.md).  |

Hevy does not document the values of `set_type` in its CSV export. The four above come from the vocabulary of its API, and any other value is reported as an error instead of guessed. Every problem is reported with its file and line, and nothing is stored while one remains.

## Liftrank CSV

A plain CSV with one row per set, for training noted by hand or in a spreadsheet, or converted from an application without its own importer. The import tells it from a Hevy export by its header. Only `date` and `exercise` are required: the other columns may be left out, and unknown columns are ignored. [examples/liftrank-workouts.csv](../examples/liftrank-workouts.csv) shows the format.

| Column       | Stored as                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `date`       | Session start: `2026-10-11`, `2026-10-11 18:30` or `2026-10-11T18:30`. A date alone starts at midnight.                        |
| `exercise`   | Exercise name, a catalog name or a name that `exercise-names.csv` maps for the source `liftrank`.                              |
| `set`        | Set number, a whole number. Empty, it takes the next number after the highest one of the same exercise in the session, from 1. |
| `load_kg`    | Load in kilograms, as the load rules expect it.                                                                                |
| `reps`       | Repetitions.                                                                                                                   |
| `rir`        | Repetitions in reserve, 0 or more.                                                                                             |
| `duration_s` | Duration in seconds.                                                                                                           |
| `warmup`     | `true` marks a warm-up; `false` or empty is a working set.                                                                     |

As with Hevy, an empty cell is missing and `0` is a value, the source is `liftrank` and a set is identified by its session start, exercise and set number, so importing the same file again changes nothing. Every problem is reported with its file and line, and nothing is stored while one remains.

## Load rules

Dated rules describe how the load of an exercise was entered. For each set, the first rule whose range covers the set's date applies.

| Field      | Meaning                                    |
| ---------- | ------------------------------------------ |
| `exercise` | Exercise name.                             |
| `from`     | First day covered.                         |
| `until`    | Last day covered, or `null` if open-ended. |
| `entry`    | One of the three kinds below.              |

- `as_entered`: the entered load is already comparable.
- `add_empty_weight` with `equipment`: plates only were entered, so the empty weight of that equipment is added.
- `not_comparable` with an optional `comment`: sets are ignored, and the comment becomes the reason.

## Empty weights

Empty weight per equipment name. An equipment without an entry has an unknown weight, and the sets that need it stay unranked.

## Standards

One list of rows per standard key, at least two rows each.

| Field        | Meaning                                                         |
| ------------ | --------------------------------------------------------------- |
| `bodyweight` | Body weight of the row.                                         |
| `thresholds` | Level thresholds in the exercise's measure, lowest level first. |

## Percentile anchors

Percentile at zero and at each threshold, so one more value than thresholds.

## Body weight

One value, applied to the whole history.

## Rank scale

Either a percentile scale or a level scale, as described in [methods.md](methods.md#rank-scale).

- **Percentile scale**: `ranks`, a list of `name` and `share`, from lowest to highest; `ceiling`, a percentile or `null`.
- **Level scale**: `levels`, one list of division names per level, from below the first threshold upwards; `top`, the rank reached at the last threshold.

Both kinds accept two optional maps, read by the site only (the ranking never uses them). Each key must be a rank name of the scale.

- **`colors`**: rank name to a colour written `#rrggbb`. A rank without a colour gets a neutral disc.
- **`dots`**: rank name to a number of dots from 1 to 12 drawn on the disc. Without it, the dots are counted from the number ending the name, so `Bronze 2` gets two. A name that does not end with a number gets none.

## Added-load conversion

Optional function from body weight, added load and estimated maximum (repetitions plus RIR) to equivalent repetitions at body weight. Without it, a `reps` set with added load stays unranked with the reason `added_load_unsupported`.

## Output

`rankAt` returns one snapshot for a reference date, and `rankHistory` one snapshot per session date. A snapshot lists ranked exercises, muscle groups, the overall rank and unranked exercises with their reason code. It also lists the exercises named by sets but missing from the catalog, so they can be mapped by hand.
