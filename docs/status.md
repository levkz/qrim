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
- **Phase 1, Slice 3 (`srs` + `loadouts`):**
  - `srs` module: FSRS-6 (`ts-fsrs@6.0.1`, 21-parameter DSR model) scheduler + `fsrs-rs` WASM optimizer adapter, direction-separated `cards`, timezone/day-cutoff sibling burying, append-only `review_log`, `/v1/srs/*` & `/v1/reviews*` OpenAPI routes (including idempotent `POST /v1/reviews/batch`), Drizzle migration `0003_abandoned_sway.sql`, updated `apps/api/openapi.json`, and regenerated `@qrim/client` SDK.
  - `loadouts` module: saved training presets (`loadouts` table, slug/UUID lookup, smart-tag & facet filtering, `maxNew`/`maxReviews` caps, contrast interleaving), built-in `"Today"` auto-loadout (`/v1/loadouts/today`, `/v1/loadouts/{id}/due`), Drizzle migration `0004_neat_green_goblin.sql`, updated `apps/api/openapi.json`, and regenerated `@qrim/client` SDK.
- **Phase 1, Slice 3+ (`identity` follow-up — OAuth + Scoped PATs):**
  - Better Auth `socialProviders` wiring (`github`, `google` via `GITHUB_CLIENT_ID`/`SECRET` and `GOOGLE_CLIENT_ID`/`SECRET`) + `bearer()` plugin, plus `GET /v1/auth/providers`.
  - Scoped Personal Access Tokens (`personal_access_tokens` table, Drizzle migration `0005_nosy_solo.sql`, `qrim_pat_` SHA-256 hashed tokens, `requireScope(...)` enforcement across `/v1/*`, `/v1/me/tokens*` CRUD, and `identity.pat_created` / `identity.pat_revoked` outbox events).
- **Verified Baseline:** `bun run typecheck` (6 workspaces), `bun run lint` (Biome, 119 files), and 85 unit/app tests across 15 files pass (live-Postgres `routes.int.test.ts` requires `docker compose up -d && bun run db:migrate`).

---

## Next Up: Phase 1, Slice 3+

> See [`docs/plan.md`](plan.md) for full task markers (`[difficult]`, `[minor]`, untagged, `[human]`) and [`AGENTS.md`](../AGENTS.md#plan--automation-task-markers) for automation handoff rules.

- `decks` / `exporters` follow-up (`[minor]`): CSV deck import and full JSON / Markdown / `review_log` export endpoints.
- Web Slice 3+ (`apps/web`): IndexedDB offline review queue (`[difficult]`), `/app/**` flashcard session + loadout launcher, typing quiz (`[difficult]`), and faceted search / retention stats (`[minor]`).

---

## Local Dev Gotchas

- Start Postgres + RustFS S3 before running integration tests: `docker compose up -d`.
- Copy `.env.example` to `.env` and export variables before running `bun run db:migrate` or `bun run test` (`set -a && source .env && set +a`).
- Run `bun run openapi:generate` after any Hono OpenAPI route change so `@qrim/client` stays in sync.
