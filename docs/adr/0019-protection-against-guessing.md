# 19. Protection against password guessing

- **Date**: 2026-11-10
- **Status**: accepted

## Context

Logins sent together all passed the wait, and each password check needs about 128 MiB.

## Decision

The login throttle, one global counter with waits after 5 failures, counts each attempt before the password is checked. Password checks run one after another.

The repository ships a Fail2Ban filter, expected on an instance open to the internet, because a global throttle lets one attacker keep the owner locked out. Server errors are logged as JSON strings, so a message cannot forge a log line.

## Rejected

- One check at a time in place of counting before the check.
- Lowering the scrypt cost.
- A ban inside the app, which would trust a header the client can forge.

## Consequences

A right password that arrives while guesses are checked also clears their count.
