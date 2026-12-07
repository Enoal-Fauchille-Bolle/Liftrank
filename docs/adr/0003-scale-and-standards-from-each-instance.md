# 3. Rank scale and standards come from each instance

- **Date**: 2026-11-01
- **Status**: accepted

## Context

The data licensing policy of the third-party standards website requires permission for reuse in another product, and its publisher does not offer a licence for personal projects.

## Decision

The repository ships no thresholds and no level percentiles. Whoever hosts an instance supplies them.

The rank scale is a data file that supports percentile and level bases. It takes optional maps from rank name to a colour (`colors`), a number of dots (`dots`) and a family (`families`). The colours and dots are stored apart from the scale the ranking reads, so they never change a rank.

## Rejected

- A field on each rank for the colour and dots, because a level scale stores its divisions as plain text.

## Consequences

An instance without standards ranks nothing. A replaced scale needs no code change. The default public scale and a freely reusable source of standards remain to be found.
