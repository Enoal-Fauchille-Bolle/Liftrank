# 16. A backup is the SQLite file itself

- **Date**: 2026-11-29
- **Status**: accepted

## Context

An instance needs a copy of its data that can be restored.

## Decision

The site downloads a copy of the database without the account and its logins, and restores one while keeping those of the instance. Every database carries the application ID `LFRK`. A restore refuses a file without it, a file failing `integrity_check`, or one whose last migration this version does not know, then copies the rows into the live tables in one transaction. Restoring asks for the current password.

## Rejected

- A JSON file of every table.
- A zip of files in the import formats, which would lose the ranking marks and the source of each set.
- A copy kept on the server only, or a server command only.
- Restoring the account too.

## Consequences

Tables added later join the backup without new code. On a new instance, the account is created first, then the copy restored.
