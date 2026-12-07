# 10. Assisted exercises stay unranked

- **Date**: 2026-11-17
- **Status**: accepted

## Context

Hevy exports the assistance of an assisted exercise as a positive load: 20 kg of help is written `20`, the same as 20 kg of added load.

## Decision

Such an exercise is marked with an open-ended `not_comparable` load rule, whose comment becomes its reason, so it stays tracked and unranked. The method does not change.

## Rejected

- Ranking body weight minus assistance: 20 kg of help on 5 repetitions at 68 kg gives about −5 equivalent repetitions.
- A standard of its own, because no source for one was found.
- Ignoring the assistance, which overrates the set.
- A new entry kind or an `assisted` column, which need a new method version for the same result.
- An empty standard alone, whose reason would mislead.
- Spotting "(Assisted)" in the name, because an exercise is never mapped by guess.

## Consequences

Nothing warns when the rule is missing, and the assistance then counts as added load.
