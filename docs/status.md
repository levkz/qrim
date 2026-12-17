# Qrim Project Status

> Living handoff tracker: current implementation state, passing checks, and exact next slice. Update this file whenever a slice lands.

- **Branch / Release Model:** Trunk-based continuous release on `main` (see [CONTRIBUTING.md](../CONTRIBUTING.md#5-branching--release-workflow))
- **Latest Tag:** `v0.1.0-alpha.1`
- **Repository:** https://github.com/levkz/qrim

---

## Completed

- **Phase 0 (Foundations):**
  - Bun TypeScript monorepo (`apps/api`, `apps/web`, `packages/{shared,input-mapping,markdown,client}`), strict `tsconfig.base.json` (zero raw JS), Biome lint/format, `docker-compose.yml` (`pgvector/pgvector:pg17` + `rustfs/rustfs:latest`), GitHub Actions CI (`openapi:generate`, `typecheck`, `lint`, `test`, `oasdiff`).
  - Licensing (`ADR-0001`): `AGPL-3.0-or-later` (`apps/*`), `MIT` (`packages/*`), `CC BY-SA 4.0` (default community content), plus `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `docs/adr/0000-template.md`.
- **Phase 1, Slice 1 (`identity` + `users`):**
  - Better Auth `identity` module (`users`, `sessions`, `accounts`, `verifications`) and `users` module (`user_profiles`, `GET /v1/me`, `PATCH /v1/me/profile`, `user.profile_updated` transactional `outbox_events`), Drizzle migrations `0000` & `0001`.
  - OpenAPI 3.1 emission (`apps/api/openapi.json`) and generated `@qrim/client` SDK.
  - Thin Nuxt 4 `useSession()` and `useProfile()` composables, `/login`, and `/app/settings` pages.
- **Phase 1, Slice 2 (`lexicon`-lite + `decks`/facets + `input` + `crds` importer):**
  - `input` module: `GET /v1/input-mappings` layered resolution backed by `@qrim/input-mapping` with `ETag` / `304` and `Cache-Control`.
  - `lexicon`-lite module: `languages` (with `variety` + `script` + NFC normalization), `concepts`, `lexemes`, `forms`, `senses`, `examples`, `example_senses`, and `pronunciations`, plus `/v1/lexicon/*` routes and `lexicon.lexeme_created` outbox events.
  - `decks` & typed facets: `decks`, `deck_cards`, materialized `deck_facets`, `smart_tags` (boolean query parser & AST evaluator in `@qrim/shared`), and `POST /v1/decks/import/crds` (`crds` YAML importer with `mang[er/ez]` and `petit(e)` variant expansion).
  - Drizzle migration `0002_lowly_dormammu.sql`, updated `apps/api/openapi.json`, and regenerated `@qrim/client` SDK.
- **Verified Baseline:** `bun run typecheck` (6 workspaces), `bun run lint` (Biome, 90 files), and 59 unit/app tests across 8 files pass (live-Postgres `routes.int.test.ts` requires `docker compose up -d && bun run db:migrate`).

---

## Next Up: Phase 1, Slice 3

- `srs` (`cards`, `ts-fsrs` scheduling, direction separation + sibling burying, append-only `review_log`, idempotent `POST /v1/reviews/batch`), `loadouts` ("Today" auto-loadout + saved presets), and Nuxt `/app/**` flashcard (4-grade) + synonym-aware typing quiz with IndexedDB offline queue.

---

## Local Dev Gotchas

- Start Postgres + RustFS S3 before running integration tests: `docker compose up -d`.
- Copy `.env.example` to `.env` and export variables before running `bun run db:migrate` or `bun run test` (`set -a && source .env && set +a`).
- Run `bun run openapi:generate` after any Hono OpenAPI route change so `@qrim/client` stays in sync.
