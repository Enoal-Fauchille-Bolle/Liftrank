# 9. A muscle rank is the mean of its exercises

- **Date**: 2026-11-17
- **Status**: accepted

## Context

A new exercise moves the muscle rank even when strength has not changed. The standards compare each exercise with the lifters who logged it, so percentiles of two exercises do not share a ruler.

## Decision

A muscle rank stays the mean of its ranked exercises. It summarises what a person does and serves motivation, without claiming a precise measure of strength.

## Rejected

- A trial period of a few sessions, because the first session logged is often not the first one done.
- A fixed list of reference exercises per muscle, which leaves out exercises a person trains.

## Consequences

One session of an exercise ranked above the others lifts the muscle at once.
