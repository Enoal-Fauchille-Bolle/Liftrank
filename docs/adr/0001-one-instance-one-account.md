# 1. One instance, one account

- **Date**: 2026-11-01
- **Status**: accepted

## Context

Liftrank is a site anyone can adapt to gamify strength training.

## Decision

Each person hosts their own instance. The site has a login page with one account, shipped with the web server, before the first page that reads or receives data.

## Rejected

None recorded.

## Consequences

One SQLite file and one account row are enough (see ADR 12 and ADR 18).
