# 7. A RIR above 4 counts as 4 (method 1.6)

- **Date**: 2026-11-15
- **Status**: accepted

## Context

The Liftrank CSV import accepts any RIR of 0 or more, while the lowest RPE of Hevy, 6, counts as RIR 4. Ten repetitions at RIR 7 counted as 17 from a CSV file and as at most 14 from Hevy.

## Decision

The ranking counts any RIR above 4 as 4, in the Epley formula and in the estimated maximum of bodyweight exercises. The database keeps the RIR as logged.

## Rejected

- Keeping the RIR as logged, because the same effort gave two results depending on the source.
- Lowering it at import, because the logged value would be lost.
- Refusing it at import, because such a file would no longer import.
- Leaving such sets unranked, because an exercise logged only at a high RIR would lose its rank.
- Another cap, because no source supports one value over another.

## Consequences

The calculator still takes a RIR from 0 to 10, so it opens on every logged set, and says that the cap applies.
