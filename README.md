# Qrim

A community-driven, open-source language learning platform where anyone can create, share, annotate, and complete structured language courses—combining CEFR curricula, FSRS spaced repetition, personal notes/overlays, and GitHub-style collaboration, with first-class support for less-taught languages.

## Tech Stack

- **Runtime & Language:** TypeScript (**Bun**)
- **API:** Hono + Zod OpenAPI 3.1 (REST + JSON + SSE for AI streaming)
- **Database & Queue:** PostgreSQL 17 (`pgvector`, `pg_trgm`), **Drizzle**, `pg-boss` background worker
- **Auth:** **Better Auth** (sessions, OAuth, scoped API/bot tokens)
- **SRS & Content:** `ts-fsrs` / `fsrs-rs` (WASM) for FSRS-6 scheduling & optimization, `unified`/`remark` (Extended Markdown)
- **Frontend:** Thin **Nuxt 4** (Vue 3, hybrid SSR/SPA), **TipTap** (MIT core), IndexedDB offline review queue, generated `@qrim/client` SDK

## Monorepo Structure

```text
.
├── apps/
│   ├── api/                 # Hono + OpenAPI 3.1 modular monolith & pg-boss workers
│   └── web/                 # Thin frontend app (SSR for public SEO + local-first study SPA)
├── packages/
│   ├── shared/              # Shared Zod schemas, domain types, and validation rules
│   ├── markdown/            # Extended Markdown parser/compiler (remark <-> ProseMirror)
│   ├── input-mapping/       # Layered compose trigger engine (e/ -> é)
│   └── client/              # Generated typed OpenAPI client (@qrim/client)
└── docs/                    # Product vision, architecture, feature catalog, and roadmap
```

## Design Principles

- **Feature-oriented modular monolith:** Strict module boundaries inside `apps/api/src/modules/` communicating via service interfaces and a transactional outbox.
- **Contract-first OpenAPI 3.1:** Single source of truth via Zod schemas, generated SDKs, native HTTP `GET` caching, and `oasdiff` breaking-change checks.
- **Strict API / client separation:** The official web app has zero privileged access; third-party clients (mobile, `crds` TUI, MCP agents) use the same public API.
- **Local-first offline SRS sync:** Append-only `review_log` queued in IndexedDB and synced idempotently via `POST /v1/reviews/batch` behind thin Vue composables.
- **SQL-first persistence:** Direct relational modeling and explicit migrations on PostgreSQL without heavy ORM magic.
- **Content as code:** Versioned course repositories, explicit attribution/licensing, and bidirectional theory ↔ exercise linking.

## Documentation

- [Project Status](docs/status.md) — current implementation state, verified baseline, and next slice
- [API Reference](docs/api.md) — implemented `/v1` REST endpoints, auth, caching, and `crds` YAML import format
- [Agent & Contributor Rules](AGENTS.md) — strict TypeScript rules, monorepo boundaries, and verification checklist
- [Coding Conventions](docs/conventions/typescript.md) — [TypeScript](docs/conventions/typescript.md), [Backend (Hono + Drizzle)](docs/conventions/backend.md), [Frontend (Nuxt 4 + TanStack Query + Pinia)](docs/conventions/frontend.md)
- [Product Vision](docs/vision.md) — problem statement, principles, hypotheses, and sustainability options
- [System Architecture](docs/architecture.md) — Unified TypeScript modular monolith, lexicon model, FSRS, plugins, and AI gateway
- [Feature Catalog](docs/features.md) — full feature breakdown organized by domain and phase
- [Execution & Validation Plan](docs/plan.md) — validation experiments, phased roadmap, and open decisions
- [Evidence-Based Language Learning Research](docs/research/language-learning-techniques.md) — SLA/cognitive science literature summary

## License

- Server & Web App: **AGPL-3.0**
- SDKs, OpenAPI Spec & Plugin API: **MIT**
- Default Community Courses & Lexicon: **CC BY-SA 4.0**

See [Licensing](docs/vision.md#9-licensing) for details.
