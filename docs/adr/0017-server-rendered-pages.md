# 17. Pages are rendered by the server

- **Date**: 2026-11-07
- **Status**: accepted

## Context

The ranking is checked by equivalence tests, and the standards belong to the instance.

## Decision

The server is built on Hono and compiled with `tsc`. It renders the pages and is the only place that computes a rank. Small scripts improve a page by asking the server for it again.

## Rejected

- A route returning only a block, which is a second rendering to keep in step.
- Computing ranks in the browser, which runs a second copy outside the tests and sends the standards to the browser.

## Consequences

The browser scripts need no bundler and no dependency.
