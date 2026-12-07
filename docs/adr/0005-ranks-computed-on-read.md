# 5. Ranks are computed on read

- **Date**: 2026-11-03
- **Status**: accepted

## Context

On a history of about 19,000 sets over 800 session dates, the current ranking takes a few milliseconds, while the full history of snapshots takes about 1.5 seconds because it recomputes every session date.

## Decision

Ranks are not stored: each read assembles the ranking input from the database and calls the ranking module.

## Rejected

- Storing ranks, which adds a table that goes stale whenever a name mapping, the scale or the method changes.

## Consequences

A change of mapping, scale or method applies at once, past ranks included.
