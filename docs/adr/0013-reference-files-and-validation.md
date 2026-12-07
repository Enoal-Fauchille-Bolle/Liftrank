# 13. Reference files and their validation

- **Date**: 2026-11-03
- **Status**: accepted

## Context

Reference data is written by hand or exported, and a wrong value changes ranks without notice.

## Decision

Flat tables are CSV and nested values are JSON, as described in [data-formats.md](../data-formats.md). Zod validates every cell, csv-parse reads the CSV, and an empty cell is never read as 0.

A numeric cell is digits, with an optional minus sign and an optional decimal part after a dot. In `thresholds.csv`, each level of a row is greater than the one before it. A load below 0 is refused in both workout formats.

## Rejected

- Reading every form `Number()` accepts, such as `1e3`.
- Refusing only a lower level, because equal levels skip a level or divide by zero.
- Reading a negative load as assistance, which changes the method.

## Consequences

A rejected file changes nothing and says why.
