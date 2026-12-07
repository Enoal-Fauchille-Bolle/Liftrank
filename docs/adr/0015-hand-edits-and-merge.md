# 15. Hand edits are kept and merged with later files

- **Date**: 2026-12-03
- **Status**: accepted

## Context

Reference data can be edited on the site, so a file sent later could erase those edits.

## Decision

Every reference file except `profile.json` can be edited on the Data page, with the same checks as a file. The table `reference_notes` keeps what the last file loaded held.

A file sent for a part that already holds data is merged by comparing three versions: the last file loaded, the saved data and the file sent. A change on one side is taken, a change on both sides is a conflict, and nothing is saved before "Apply". Loading a whole directory from the command line, or removing a file, replaces the data and clears its notes.

## Rejected

- A file that replaces everything.
- Clearing the notes after "Apply", which hides a kept edit.
- Copies of the tables or files on disk in place of the notes.
- A merge kept waiting on the server.

## Consequences

A hand edit kept against a file stays noted, so the same file cannot overwrite it unseen.
