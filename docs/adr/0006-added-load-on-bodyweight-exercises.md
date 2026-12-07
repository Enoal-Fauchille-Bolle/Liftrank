# 6. Added load on bodyweight exercises is ranked

- **Date**: 2026-11-02
- **Status**: accepted

## Context

These sets first stayed unranked, because the conversion of added load into equivalent repetitions had been reconstructed from a third-party calculator. On 2026-11-14 it was identified as the Epley formula applied to body weight plus added load, read back as repetitions at body weight (see [methods.md](../methods.md)).

## Decision

The ranking module receives the conversion as a parameter, and the site passes it `addedLoadToReps`. Level percentiles and the scale ceiling are passed in as data too. The function keeps the order of operations of the reference implementation and runs even without added load.

## Rejected

- Running it only with added load, because the shipped function would no longer be the one the equivalence tests check.
- An estimate in the calculator alone, which would then disagree with the other pages.
- Another conversion, because no published study validates one for bodyweight exercises.
- Leaving these sets unranked, because the formula needs no private source.

## Consequences

Such a set gets a rank on every page. Without added load, the conversion gives the estimated maximum up to rounding.
