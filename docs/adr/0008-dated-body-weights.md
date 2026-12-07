# 8. Body weights are dated (method 1.7)

- **Date**: 2026-11-15
- **Status**: accepted

## Context

One body weight served every date, so changing it rewrote every past rank.

## Decision

A date uses the latest weight dated that day or before. Thresholds use the weight of the date being ranked, and the conversion of added load uses the weight of the set's day. Current ranks use the latest weight. Before the first weight nothing is ranked on a date, and a `reps` set of such a day stays unranked.

Weights are stored in the `bodyweights` table, one row per date, entered on the Settings page or imported from the optional `profile.json`. An import merges them by date and replaces an existing weight only after confirmation. A weight stored before dates existed ranks nothing until it is given one.

## Rejected

- Freezing past snapshots, which contradicts ADR 5.
- Thresholds read at one fixed body weight, because ranks would drift from the standards.
- One value with a note on the pages, because past ranks would still move.
- Every weight taken at the date ranked, or every weight at the set's day.
- Applying the first weight to the dates before it, because it is a guess for those dates.
- Dating an old weight from the first session or from the upgrade, because either date is a guess.

## Consequences

The history keeps the weight of each date, so its last point can differ from the current ranks.
