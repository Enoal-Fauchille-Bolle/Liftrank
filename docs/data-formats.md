# Data formats

The ranking module in `src/ranking/` reads no file. It receives the data below as values (`RankingData` in `src/ranking/types.ts`) and returns ranks. Dates are ISO calendar dates (`YYYY-MM-DD`), loads are in kilograms and durations in seconds.

## Reference files

An instance describes its reference data in one directory. The loader in `src/reference/` reads it, checks it and stores it in the database in a single transaction. A new load replaces the previous reference data. The `examples/` directory holds an invented set to copy. The copy, usually named `data/`, is ignored by git, so real values such as body weight stay out of commits.

| File                      | Format | Content                                                                  |
| ------------------------- | ------ | ------------------------------------------------------------------------ |
| `exercises.csv`           | CSV    | Columns `name`, `muscle`, `standard`, `measure`, `mapping`.              |
| `load-rules.csv`          | CSV    | Columns `exercise`, `from`, `until`, `entry`, `equipment`, `comment`.    |
| `empty-weights.csv`       | CSV    | Columns `equipment`, `weight_kg`.                                        |
| `thresholds.csv`          | CSV    | Columns `standard`, `bodyweight`, then `level_1` to `level_n`. Optional. |
| `percentile-anchors.json` | JSON   | List of `n + 1` percentiles, from 0 to 100. Optional.                    |
| `scale.json`              | JSON   | Rank scale, see [Rank scale](#rank-scale).                               |
| `profile.json`            | JSON   | `{ "bodyweight": 70 }`, in kilograms.                                    |

- **Cells**: an empty cell means a missing value, and `0` is a value. `until` empty means open-ended, `measure` empty means cardio, `standard` empty means no standard applies.
- **Columns**: the header must list exactly the columns above, in any order. An unknown, missing or repeated column is an error.
- **Standards**: `level_1` is the lowest level. The number of levels `n` comes from the header and is the same for the whole file. Each standard needs at least two body weights. The two optional files come together, because the anchors depend on the number of levels. Without them, no exercise is ranked.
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

## Added-load conversion

Optional function from body weight, added load and estimated maximum (repetitions plus RIR) to equivalent repetitions at body weight. Without it, a `reps` set with added load stays unranked with the reason `added_load_unsupported`.

## Output

`rankAt` returns one snapshot for a reference date, and `rankHistory` one snapshot per session date. A snapshot lists ranked exercises, muscle groups, the overall rank and unranked exercises with their reason code. It also lists the exercises named by sets but missing from the catalog, so they can be mapped by hand.
