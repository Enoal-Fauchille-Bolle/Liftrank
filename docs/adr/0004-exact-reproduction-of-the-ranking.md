# 4. The ranking reproduces the reference results exactly

- **Date**: 2026-11-01
- **Status**: accepted

## Context

The ranking was first written as a reference implementation, ported to TypeScript from method 1.5.

## Decision

The TypeScript module matches the reference results exactly, with no tolerance. Pure functions in `src/ranking/` perform no I/O, and ESLint enforces it.

## Rejected

None recorded.

## Consequences

The comparison data contains personal training data, so those tests stay out of the repository. Any method change needs a new version number.
