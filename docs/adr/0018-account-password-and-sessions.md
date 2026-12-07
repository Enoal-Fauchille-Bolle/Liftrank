# 18. Account, password and sessions

- **Date**: 2026-11-07
- **Status**: accepted

## Context

An instance has one account and no email address to recover it with.

## Decision

The first visitor creates the account with a setup code printed in the logs. The username is free text, compared without regard to case. The password has 15 to 128 characters (minimum from NIST SP 800-63B-4), is normalised with Unicode NFKC and hashed with scrypt. A login lasts 7 days, and the database keeps only the SHA-256 of the cookie token. Hono's `csrf()` and `SameSite=Lax` protect forms.

A forgotten password is reset from the login page with a code printed in the logs, valid 10 minutes and cancelled after 5 wrong tries. A reset ends every session.

## Rejected

- A separate throttle for the reset code, which would block the owner under a steady attack.

## Consequences

Reading the logs of the server is what proves ownership. A leaked database holds no usable cookie.
