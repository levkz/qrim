# Contributing to Qrim

Thank you for helping build Qrim! Before opening a pull request, please read the conventions below so code, API contracts, and documentation stay consistent.

## 1. Required Reading

- [AGENTS.md](AGENTS.md) — monorepo boundaries, hard rules, GitHub Issues / Projects v2 workflow, and verification gate
- [TypeScript Conventions](docs/conventions/typescript.md) — strict TypeScript rules (zero raw JS, zero `any`), Biome, and testing
- [Backend Conventions](docs/conventions/backend.md) — Hono OpenAPI routes, Drizzle `db | tx`, RFC 9457 errors, and `pg-boss` outbox
- [Frontend Conventions](docs/conventions/frontend.md) — thin Nuxt 4 composables, Nuxt UI v4 (`ADR-0012`), TanStack Query `queryKeys`, Pinia UI state, and IndexedDB queue

## 2. Local Development Setup

### Prerequisites

- **Bun** (`>= 1.4`)
- **Docker** (PostgreSQL 17 with `pgvector` + RustFS S3)
- **GitHub CLI (`gh`)** (for claiming issues and syncing the `Qrim Agent Roadmap` Project v2 board)

### Commands

```bash
cp .env.example .env
docker compose up -d
bun install
bun run db:migrate
bun run dev:api   # Hono OpenAPI server on http://localhost:8080
bun run dev:web   # Thin Nuxt 4 app on http://localhost:3000
```

## 3. Pre-PR Verification Gate

Run the unified verification gate before opening or merging any pull request:

```bash
bun run verify
```

`bun run verify` runs `openapi:generate`, `oasdiff` (when installed), `db:migrate`, `typecheck`, `lint`, and all unit + live-Postgres integration tests across workspaces. If you change architecture, API contracts, or user-visible behavior, update the relevant files in [`docs/`](docs/plan.md) in the **same commit/PR**.

## 4. Task Queue & GitHub Projects v2 Commands

Atomic tasks are tracked as GitHub Issues ([`.github/ISSUE_TEMPLATE/agent-task.yml`](.github/ISSUE_TEMPLATE/agent-task.yml)) and synced to the **Qrim Agent Roadmap** GitHub Project v2 board:

```bash
bun run pm:list                           # inspect open issues, tiers, and blockers
bun run pm:next --agent=antigravity       # preview next unblocked task (or --agent=opencode)
bun run pm:claim <issue> --agent=...      # mark status:in-progress & create .worktrees/issue-<N>
bun run pm:pr <issue> --summary="..."     # push branch, open PR, queue squash auto-merge on CI
bun run pm:sync-project                   # sync all issues to GitHub Projects v2 (requires 'project' scope)
```

## 5. Licensing of Contributions

By contributing to Qrim, you agree that your contributions are licensed under the layer's license (see [`LICENSE`](LICENSE)):
- `apps/*` → **AGPL-3.0-or-later**
- `packages/*` → **MIT**
- Community courses & lexicon contributions → **CC BY-SA 4.0** (unless explicitly marked otherwise)

## 6. Branching & Release Workflow

Qrim follows a **trunk-based continuous release** model on `main`:
- **`main` is always green and releasable.** Work on short-lived `feat/<issue>-<slug>` or `fix/*` branches (in isolated `.worktrees/issue-<N>` worktrees for automated agents) and squash-merge via pull request once GitHub Actions CI passes (`openapi:generate`, `db:migrate`, `typecheck`, `lint`, `test`, `oasdiff`).
- **No long-lived `release/*` branches.** Releases are cut directly from `main` using annotated **SemVer 2.0.0** tags (`v0.1.0-alpha.1`, `v0.1.0-beta.1`, `v0.1.0`, `v1.0.0`).
