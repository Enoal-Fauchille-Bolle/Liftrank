# Data formats

The ranking module in `src/ranking/` reads no file. It receives the data below as values (`RankingData` in `src/ranking/types.ts`) and returns ranks. Dates are ISO calendar dates (`YYYY-MM-DD`), loads are in kilograms and durations in seconds.

## CSV files

Every CSV file, reference or workout, follows the same syntax.

- **Encoding**: UTF-8, with or without a byte order mark. A spreadsheet saves it with its "CSV UTF-8" option.
- **Separator**: a comma. A semicolon, the default of some spreadsheets, is not accepted.
- **Quotes**: a cell holding a comma is written between double quotes, and a double quote inside it is written twice.
- **Header**: the first line names the columns, written exactly as below, in lowercase.
- **Lines**: empty lines are skipped, and spaces around a cell are removed.
- **Numbers**: digits with an optional minus sign in front and an optional decimal part, a dot as decimal mark and no thousands separator, so `82.5` and not `82,5`. Forms such as `.5`, `5.`, `+5`, `1e3` or `0x10` are refused.
- **Empty and zero**: an empty cell means a missing value, and `0` is a value.
- **Names**: a name that refers to another file must match it exactly, capitals and accents included.

## Reference files

An instance describes its reference data in one directory. The loader in `src/reference/` reads it, checks it and stores it in the database in a single transaction. From the command line, a load reads the whole directory and replaces the previous reference data, except body weights, which are merged by date. The Data page (`/data`) also takes a few files at a time: each file sent replaces only its own part of the data, the parts not sent stay as saved, and a file with a problem is refused alone while the others load. Each file is checked against the files sent with it and the saved ones, so `exercise-names.csv` may only name an exercise of the `exercises.csv` sent or saved. The ranking starts once the four required files are loaded, and the page can remove `exercise-names.csv`, or `thresholds.csv` together with `percentile-anchors.json`. The same page edits each file except `profile.json` by hand, through the "Edit" button of its tile and with the same checks; a file sent after hand edits is merged with them, see [ADR 15](adr/0015-hand-edits-and-merge.md). The `examples/` directory holds an invented set to copy. The copy, usually named `data/`, is ignored by git, so real values such as body weight stay out of commits.

The "Download" button of the Data page gives a file back as saved, hand edits included, in the format described here. A downloaded file sent back unchanged is saved without a merge window. Drafts of standards and a level still being added are left out. The thresholds and the percentile anchors have no download while no standard exists.

| File                      | Format | Content                                                                  |
| ------------------------- | ------ | ------------------------------------------------------------------------ |
| `exercises.csv`           | CSV    | Columns `name`, `muscle`, `standard`, `measure`, `mapping`.              |
| `exercise-names.csv`      | CSV    | Columns `source`, `name`, `exercise`. Optional.                          |
| `load-rules.csv`          | CSV    | Columns `exercise`, `from`, `until`, `entry`, `equipment`, `comment`.    |
| `empty-weights.csv`       | CSV    | Columns `equipment`, `weight_kg`.                                        |
| `thresholds.csv`          | CSV    | Columns `standard`, `bodyweight`, then `level_1` to `level_n`. Optional. |
| `percentile-anchors.json` | JSON   | List of `n + 1` percentiles, from 0 to 100. Optional.                    |
| `scale.json`              | JSON   | Rank scale, see [Rank scale](#rank-scale).                               |
| `profile.json`            | JSON   | Dated body weights, see [profile.json](#profilejson). Optional.          |

- **Cells**: `until` empty means open-ended, `measure` empty means cardio, `standard` empty means no standard applies.
- **Columns**: the header must list exactly the columns above, in any order. An unknown, missing or repeated column is an error.
- **Standards**: `level_1` is the lowest level. The number of levels `n` comes from the header and is the same for the whole file. Each standard needs at least two body weights. The two optional files come together, because the anchors depend on the number of levels. Without them, no exercise is ranked.
- **Exercise names**: one row per name a source application uses, with the catalog exercise it stands for. The same name may appear for two sources, but not twice for one. Without the file, every name is reported as unmapped.
- **Errors**: every problem is reported with its file and line, and nothing is stored while one remains.

### profile.json

```json
{ "bodyweights": [{ "date": "2026-01-01", "bodyweight": 70 }] }
```

- **Weights**: each has a `date` (`YYYY-MM-DD`) and a `bodyweight` in kilograms, above 0. A date appears once. The order does not matter.
- **No undated weight**: the earlier form `{ "bodyweight": 70 }` is refused, because a weight without a date would be a guess for every past session.
- **Merge**: a load adds the file's weights to those already stored. A date that already holds another weight is replaced only after confirmation: the Data page shows what changes in a dialog, and without its script the server refuses the load and offers a box to tick. Weights missing from the file stay.
- **Without the file**: nothing changes in the stored weights.

### exercises.csv

| Column     | Required | Allowed values                                                                                                | Example       |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------- | ------------- |
| `name`     | Yes      | Any text, once per file.                                                                                      | `Bench press` |
| `muscle`   | Yes      | Any text. Exercises with the same text form one muscle group.                                                 | `Chest`       |
| `standard` | No       | A `standard` key of `thresholds.csv`. A key missing from it is not an error, but the exercise stays unranked. | `bench-press` |
| `measure`  | No       | `1rm`, `reps` or `time`; empty for cardio.                                                                    | `1rm`         |
| `mapping`  | Yes      | `exact`, `close`, `to_verify`, `to_confirm` or `none`.                                                        | `exact`       |

### exercise-names.csv

| Column     | Required | Allowed values                                                 | Example                 |
| ---------- | -------- | -------------------------------------------------------------- | ----------------------- |
| `source`   | Yes      | Any text. The importers use `hevy` and `liftrank`.             | `hevy`                  |
| `name`     | Yes      | The name as the source application writes it, once per source. | `Bench Press (Barbell)` |
| `exercise` | Yes      | A `name` of `exercises.csv`.                                   | `Bench press`           |

### load-rules.csv

| Column      | Required | Allowed values                                                                                                                                         | Example                |
| ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `exercise`  | Yes      | A `name` of `exercises.csv`.                                                                                                                           | `Barbell curl`         |
| `from`      | Yes      | A real date written `YYYY-MM-DD`.                                                                                                                      | `2026-01-01`           |
| `until`     | No       | A date written `YYYY-MM-DD`, not before `from`; empty for open-ended.                                                                                  | `2026-03-31`           |
| `entry`     | Yes      | `as_entered`, `add_empty_weight` or `not_comparable`, see [Load rules](#load-rules).                                                                   | `add_empty_weight`     |
| `equipment` | Depends  | Required with `add_empty_weight`, empty otherwise. It is not checked against `empty-weights.csv`: an equipment missing there leaves its sets unranked. | `EZ bar`               |
| `comment`   | No       | Allowed with `not_comparable` only.                                                                                                                    | `Machine not recorded` |

When several rows cover the same date for one exercise, the first one in the file applies. An exercise without a row counts its load as entered.

### empty-weights.csv

| Column      | Required | Allowed values                                          | Example  |
| ----------- | -------- | ------------------------------------------------------- | -------- |
| `equipment` | Yes      | Any text, once per file, as `load-rules.csv` writes it. | `EZ bar` |
| `weight_kg` | Yes      | A number, 0 or more.                                    | `8`      |

### thresholds.csv

| Column                 | Required | Allowed values                                                                                                                                  | Example       |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `standard`             | Yes      | Any text, the key that `exercises.csv` refers to.                                                                                               | `bench-press` |
| `bodyweight`           | Yes      | A number above 0, once per standard. Each standard needs at least two rows.                                                                     | `80`          |
| `level_1` to `level_n` | Yes      | A number, 0 or more, in the exercise's measure. At least two levels, numbered from 1 with no gap. Each level is greater than the one before it. | `40`          |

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
| `counted`                         | Ranking mark of the set itself: see below.                       |

- **Identity**: a set is identified by its source, session start, exercise and set number. An export that overlaps an earlier one adds only the sets it brings. When a stored set comes back with other values, the newest import replaces it.
- **Report**: an import returns how many sets were added, updated and unchanged, the names that no row of `exercise-names.csv` maps and the catalog does not contain, and the sets with a mark of their own whose values changed.
- **Ranking marks**: `counted` is `false` for a set taken out of the ranking by hand, `true` for a set put back under a workout, exercise or muscle taken out, and `null` when the set follows them. The table `ranking_marks` holds the workouts (by start), exercises and muscles (by catalog name) taken out, and the exercises put back under their muscle. The first mark that applies decides: the set's own, its workout, its exercise's own, its muscle. An import never changes a mark; a mark stays on the set found again by its identity.
- **Mapping**: names are mapped to the catalog when the sets are read, so editing `exercise-names.csv` applies to sets already imported. A name without a mapping passes through unchanged, and the ranking lists it among the unknown exercises.

## Hevy export

The importer reads the CSV export in French, where dates look like `1 nov. 2026, 11:26`, and in English, where they look like `1 Nov 2026, 11:26`. It requires the columns below and ignores the others, such as the title, the notes, the distance and the superset.

| Column             | Stored as                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `start_time`       | Session start, such as `1 nov. 2026, 11:26` or `1 Nov 2026, 11:26`.                                                    |
| `exercise_title`   | Exercise name.                                                                                                         |
| `set_index`        | Set number, a whole number counted from 0.                                                                             |
| `set_type`         | `warmup` marks a warm-up. `normal`, `failure` and `dropset` are working sets.                                          |
| `weight_kg`        | Load, a number, 0 or more, or empty.                                                                                   |
| `reps`             | Repetitions, a whole number, 0 or more, or empty.                                                                      |
| `duration_seconds` | Duration, a number, 0 or more, or empty.                                                                               |
| `rpe`              | A number from 0 to 10, or empty, stored as repetitions in reserve equal to `10 − RPE`, as in [methods.md](methods.md). |

The month of `start_time` is one of `janv`, `févr`, `mars`, `avr`, `mai`, `juin`, `juil`, `août`, `sept`, `oct`, `nov` and `déc`, with or without its final dot, and the time is on 24 hours, such as `9:05` or `18:30`.

Hevy does not document the values of `set_type` in its CSV export. The four above come from the vocabulary of its API, and any other value is reported as an error instead of guessed. Every problem is reported with its file and line, and nothing is stored while one remains.

## Liftrank CSV

A plain CSV with one row per set, for training noted by hand or in a spreadsheet, or converted from an application without its own importer. The import tells it from a Hevy export by its header. Only `date` and `exercise` are required: the other columns may be left out, and unknown columns are ignored. [examples/liftrank-workouts.csv](../examples/liftrank-workouts.csv) shows the format.

| Column       | Stored as                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `date`       | Session start: `2026-10-11`, `2026-10-11 18:30` or `2026-10-11T18:30`. A date alone starts at midnight.                                   |
| `exercise`   | Exercise name, a catalog name or a name that `exercise-names.csv` maps for the source `liftrank`.                                         |
| `set`        | Set number, a whole number, 0 or more. Empty, it takes the next number after the highest one of the same exercise in the session, from 1. |
| `load_kg`    | Load in kilograms, as the load rules expect it: a number, 0 or more.                                                                      |
| `reps`       | Repetitions, a whole number, 0 or more.                                                                                                   |
| `rir`        | Repetitions in reserve, a number, 0 or more.                                                                                              |
| `duration_s` | Duration in seconds, a number, 0 or more.                                                                                                 |
| `warmup`     | `true` marks a warm-up; `false` or empty is a working set. Written in lowercase.                                                          |

As with Hevy, an empty cell is missing and `0` is a value, the source is `liftrank` and a set is identified by its session start, exercise and set number, so importing the same file again changes nothing. Two rows with the same session start, exercise and set number are an error. Every problem is reported with its file and line, and nothing is stored while one remains.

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

An assisted exercise, such as an assisted pull-up, takes an open-ended `not_comparable` row, for example with the comment `Assisted exercise`, because Hevy exports the assistance as a positive load, the same as added load.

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

Dated weights, each a `date` and a `bodyweight` in kilograms, sorted by date with one per date. A date uses the latest weight dated that day or before. Before the first one, no body weight is known: a snapshot of such a date ranks nothing (reason `bodyweight_unknown_on_rank_date`), and a `reps` set of such a day stays unranked (reason `bodyweight_unknown_on_set_date`). The site keeps them in the `bodyweights` table. A weight stored before weights had dates stays in the `profile` table, ranks nothing and waits for a date.

## Rank scale

Either a percentile scale or a level scale, as described in [methods.md](methods.md#rank-scale).

- **Percentile scale**: `ranks`, a list of `name` and `share`, from lowest to highest; `ceiling`, a percentile or `null`.
- **Level scale**: `levels`, one list of division names per level, from below the first threshold upwards; `top`, the rank reached at the last threshold.

Both kinds accept three optional maps, read by the site only (the ranking never uses them). Each key must be a rank name of the scale.

- **`colors`**: rank name to a colour written `#rrggbb`. A rank without a colour gets a neutral disc.
- **`dots`**: rank name to a number of dots from 1 to 12 drawn on the disc. Without it, the dots are counted from the number ending the name, so `Bronze 2` gets two. A name that does not end with a number gets none.
- **`families`**: rank name to the name of its family, such as `Iron` for `Iron 1`. A chart with one column per rank labels each family once, under its ranks. The ranks of a family must follow each other on the ladder. A rank without a family is labelled with its own name.

## Hand edits

The table `reference_notes` keeps, for each part edited by hand, what the last file loaded held, so that a later file can be merged with the edits. Each row has a `file`, a row key in `row_key` and `row_key2`, a `field`, a `kind` and the `original` value written as in the file.

| `kind`    | Meaning                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `changed` | A cell edited by hand. `original` is its value in the last file, or empty for a cell that file did not hold, such as a level added by hand. |
| `added`   | A row added by hand. `field` and `original` are empty.                                                                                      |
| `deleted` | A row deleted by hand, one note per cell outside its key.                                                                                   |
| `block`   | `load-rules.csv`, `percentile-anchors.json` and `scale.json`: one note per cell of the last file, after a marker row with empty keys.       |

Drafts of standards live in `standard_drafts` and `standard_draft_thresholds`, apart from `thresholds.csv`. A level being added lives in `pending_level` (its percentile), `pending_level_values` (one value per standard row) and, on a level scale, `pending_level_ranks`.

## Added-load conversion

Optional function from body weight (of the set's day), added load and estimated maximum (repetitions plus RIR) to equivalent repetitions at body weight. Without it, a `reps` set with added load stays unranked with the reason `added_load_unsupported`. The site passes `addedLoadToReps`, the formula of `docs/methods.md`.

## Output

`rankAt` returns one snapshot for a reference date, and `rankHistory` one snapshot per session date. `rankAt` reads the thresholds at the body weight of the reference date, or of the date given as `bodyweightDate`, which the current ranks set to a later day. A snapshot lists ranked exercises, muscle groups, the overall rank and unranked exercises with their reason code. It also lists the exercises named by sets but missing from the catalog, so they can be mapped by hand.
