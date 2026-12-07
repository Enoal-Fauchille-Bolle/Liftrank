# 11. Sets are taken out of the ranking, not deleted

- **Date**: 2026-11-22
- **Status**: accepted

## Context

Some logged sets should not count.

## Decision

A set, a workout, an exercise or a muscle can be taken out of the ranking and put back. Nothing is removed from the database: the ranking reads the sets without those taken out, so the method does not change. The first mark that applies decides: the set's own, its workout, its exercise's own, its muscle. Switching a whole again clears the put-backs below it and keeps what was taken out on its own.

A confirmation lists the effect before any change, and what is taken out stays visible with its reason. A re-import keeps a mark on the set found again, and lists it for checking when its values changed.

## Rejected

- Deleting sets.
- A whole day as the unit.
- Hiding what is marked.
- Dropping a mark, or keeping it silently, when a re-import changes its set.

## Consequences

The marks exist only in the database.
