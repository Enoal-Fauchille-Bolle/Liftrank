# 14. One importer per source, one table of sets

- **Date**: 2026-11-03
- **Status**: accepted

## Context

Training data comes from other applications, each with its own format.

## Decision

Each source gets its own importer, and the database and the ranking stay independent of any format. Hevy came first. A plain Liftrank CSV, one row per set, covers training noted by hand or converted from any tool, and the two are told apart by their header.

Sets are stored in one table with the exercise name as the source writes it, mapped to the catalog through `exercise-names.csv` when read. Importers convert units and vocabulary before storing. When a re-import finds a stored set with different values, the newest one replaces it and the import reports how many changed.

## Rejected

None recorded.

## Consequences

A new mapping applies without a new import, and a name without a mapping stays visible as an unknown exercise. A file describing the columns of any CSV remains for later.
