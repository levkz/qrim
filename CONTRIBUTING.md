# Contributing to Qrim

Thank you for helping build Qrim! Before opening a pull request, please read the conventions below so code, API contracts, and documentation stay consistent.

## 1. Required Reading

- [AGENTS.md](AGENTS.md) — monorepo boundaries, hard rules, and verification checklist
- [TypeScript Conventions](docs/conventions/typescript.md) — strict TypeScript rules (zero raw JS, zero `any`), Biome, and testing
- [Backend Conventions](docs/conventions/backend.md) — Hono OpenAPI routes, Drizzle `db | tx`, RFC 9457 errors, and `pg-boss` outbox
- [Frontend Conventions](docs/conventions/frontend.md) — thin Nuxt 4 composables, TanStack Query `queryKeys`, Pinia UI state, and IndexedDB queue

## 2. Local Development Setup

### Prerequisites

- **Bun** (`>= 1.4`)
- **Docker** (PostgreSQL 17 with `pgvector` + RustFS S3)

### Commands

```bash
cp .env.example .env
docker compose up -d
bun install
bun run db:migrate
bun run dev:api   # Hono OpenAPI server on http://localhost:8080
bun run dev:web   # Thin Nuxt 4 app on http://localhost:3000
```

## 3. Pre-PR Verification Checklist

Run every check before submitting changes:

```bash
bun run openapi:generate   # regenerate apps/api/openapi.json + @qrim/client
bun run typecheck          # zero TypeScript errors across all workspaces
bun run lint               # Biome formatting & lint rules
bun test                   # unit & integration tests
```

If you change architecture, API contracts, or user-visible behavior, update the relevant files in [`docs/`](docs/plan.md) in the **same commit**.

## 4. Licensing of Contributions

By contributing to Qrim, you agree that your contributions are licensed under the layer's license (see [`LICENSE`](LICENSE)):
- `apps/*` → **AGPL-3.0-or-later**
- `packages/*` → **MIT**
- Community courses & lexicon contributions → **CC BY-SA 4.0** (unless explicitly marked otherwise)

## 5. Branching & Release Workflow

Qrim follows a **trunk-based continuous release** model on `main`:
- **`main` is always green and releasable.** Work on short-lived `feat/*` or `fix/*` branches and merge via pull request after CI passes (`openapi:generate`, `typecheck`, `lint`, `test`, `oasdiff`).
- **No long-lived `release/*` branches.** Releases are cut directly from `main` using annotated **SemVer 2.0.0** tags (`v0.1.0-alpha.1`, `v0.1.0-beta.1`, `v0.1.0`, `v1.0.0`).
