# 20. The server is set by environment variables

- **Date**: 2026-11-07
- **Status**: accepted

## Context

Environment variables suit Docker and a homelab service.

## Decision

`LIFTRANK_HOST`, `LIFTRANK_PORT` and `LIFTRANK_DB` set the server (see [hosting.md](../hosting.md) for the current list). It listens on `127.0.0.1` by default, because whoever holds the setup code can create the account. An invalid value stops it.

## Rejected

- Command-line flags and a configuration file.

## Consequences

Exposing an instance is an explicit choice.
