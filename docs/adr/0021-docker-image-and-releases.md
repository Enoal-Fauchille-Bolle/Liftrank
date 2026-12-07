# 21. Docker image, releases and health check

- **Date**: 2026-11-12
- **Status**: accepted

## Context

Any host needs a way to run Liftrank and to know what an update brings.

## Decision

The repository holds `deploy/Dockerfile`, `deploy/docker-compose.yml` and a workflow that builds the image on each `v*` tag and pushes it to `ghcr.io`, for amd64 and for arm64 through QEMU. The final stage is `node:24-trixie-slim`, the server runs as the `node` user and data lives in a named volume. The published port is bound to `127.0.0.1` by default.

Each tag also gets a GitHub Release, whose notes git-cliff writes from the Conventional Commits. `/healthz` reads one row of the database and answers with its status code alone.

## Rejected

- Cluster manifests here, which would hold one host's domain and paths.
- Alpine, the full Debian image and distroless.
- A port open by default, because Docker bypasses the host firewall.
- GitHub's generated notes, built from pull requests, and the raw `git log`.

## Consequences

A security fix carries the `security` scope so that the release notes list it.
