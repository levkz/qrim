# AGENTS.md

Instructions for AI coding agents and human contributors working in **Qrim**.

## Stack Summary

- **Language:** Strict **TypeScript only** across all apps, packages, scripts, and config files (zero raw `.js`, `.mjs`, or `.cjs` files).
- **Runtime & Package Manager:** Bun (`bun run`, `bun test`).
- **Backend (`apps/api`):** Hono + `@hono/zod-openapi` (OpenAPI 3.1 REST + SSE), Drizzle ORM + PostgreSQL 17 (`pgvector`, `pg_trgm`), `pg-boss` job queue, Better Auth, `ts-fsrs` / `fsrs-rs` (WASM), Biome.
- **Frontend (`apps/web`):** Thin Nuxt 4 (Vue 3, hybrid SSR for public catalog/lexicon, SPA for `/app/**`), TanStack Query (`@tanstack/vue-query`), Pinia (UI state only), IndexedDB offline review queue, TipTap (MIT core).
- **Shared Packages (`packages/*`):** `@qrim/shared`, `@qrim/client`, `@qrim/markdown`, `@qrim/input-mapping`.

---

## Read Before Editing

| Scope | Required Reading |
|---|---|
| **Current progress & next slice** | [`docs/status.md`](docs/status.md) |
| **Any code or config** | [`docs/conventions/typescript.md`](docs/conventions/typescript.md) |
| **`apps/api/**`** | [`docs/conventions/backend.md`](docs/conventions/backend.md) |
| **`apps/web/**`** | [`docs/conventions/frontend.md`](docs/conventions/frontend.md) |
| **System design & modules** | [`docs/architecture.md`](docs/architecture.md) |
| **Product scope & roadmap** | [`docs/vision.md`](docs/vision.md), [`docs/features.md`](docs/features.md), [`docs/plan.md`](docs/plan.md) |

---

## Monorepo Import Boundaries

1. **`packages/*` → never import from `apps/*`.** Shared packages must stay runtime- and framework-agnostic.
2. **`apps/web` → never import from `apps/api`.** The frontend may only import `@qrim/client`, `@qrim/shared`, `@qrim/markdown`, and `@qrim/input-mapping`.
3. **Backend module isolation:** Code inside `apps/api/src/modules/<feature>/` may only import another module's public `index.ts` (service interface & public types)—never its `repository.ts`, internal helpers, or Drizzle `pgTable` definitions directly.
4. **Database ownership:** Only a module's own `repository.ts` may query its tables. Cross-module side effects go through service interfaces or transactional `outbox_events` → `pg-boss`.

---

## Hard Rules (Never Do)

- **Never write raw JS files.** Every source, script, test, and config file must be `.ts` (or `.vue` with `<script setup lang="ts">`).
- **Never use `any`, non-null `!` assertions in prod code, or bare `@ts-ignore`.** Parse untrusted I/O with Zod schemas at the boundary.
- **Never call `fetch`, `$fetch`, or `@qrim/client` directly inside `.vue` components.** Always route data access and mutations through thin domain composables (`app/composables/use*.ts`).
- **Never put business logic, auth checks, or database queries in Nuxt `server/` (Nitro).** Nitro is strictly for thin SSR rendering of public routes.
- **Never mirror server entities in Pinia.** Server state belongs in TanStack Query; Pinia holds only client/UI state.
- **Never inline raw TanStack Query key arrays in components or composables.** Always use the centralized `queryKeys` factory (`app/queries/keys.ts`).
- **Never read `process.env` or `Bun.env` inside feature modules.** Validate environment variables once in `apps/api/src/config.ts` and inject config.
- **Never register unvalidated Hono routes.** Every endpoint must use `createRoute(...)` from `@hono/zod-openapi` so `/openapi.json` stays the single source of truth.
- **Never leak raw SQL errors or stack traces in HTTP responses.** Throw typed `AppError` subclasses mapped centrally to RFC 9457 `application/problem+json`.
- **Never run `drizzle-kit push` against shared/production databases.** Always generate and commit SQL migrations via `drizzle-kit generate`.

---

## Plan & Automation Task Markers

Roadmap tasks in [`docs/plan.md`](docs/plan.md) use GitHub-style checkboxes (`- [ ]` / `- [x]`) with optional marker tags immediately after the checkbox:

| Marker | Meaning | Automation Model Routing |
|---|---|---|
| `[difficult]` | Complex architectural, algorithmic, schema/migration, or multi-module work | Delegate via `invoke_subagent` with `Model: "pro"` |
| `[minor]` | Small, isolated, or mechanical changes | Delegate via `invoke_subagent` with `Model: "flash"` |
| *(untagged)* | Standard engineering task | Handle directly on the active/default model |
| `[human]` | Discovery interviews, creator outreach, external-repo tasks, or manual ops | **Skip** in automated coding runs |

When picking up work (manually or via scheduled automation):

1. Check `git status` and `git diff` first; if unfinished in-progress work exists, resume and complete it before starting a new item.
2. Cross-reference [`docs/status.md`](docs/status.md) (`## Next Up`) and select the next unchecked (`- [ ]`) non-`[human]` item in [`docs/plan.md`](docs/plan.md).
3. Mark the item `- [x]` in [`docs/plan.md`](docs/plan.md) and update [`docs/status.md`](docs/status.md) (plus [`docs/api.md`](docs/api.md) if HTTP routes changed) **only after** all verification checks pass.

---

## Verification Checklist

Before finishing any code change (once Phase 0 workspace scripts exist):

1. `bun run typecheck` — zero TypeScript errors across all workspaces.
2. `bun run lint` — Biome formatting and lint rules pass with zero warnings/errors.
3. `bun run test` — unit and integration tests pass (`bun test packages apps/api`).
4. If Drizzle schemas changed: run `bun run db:generate` and commit the SQL migration.
5. If API contracts changed: run `bun run openapi:generate`, verify `oasdiff` passes without unintended breaking changes, and update [`docs/api.md`](docs/api.md).
6. Update [`docs/status.md`](docs/status.md) (when completing a slice), [`docs/plan.md`](docs/plan.md), and relevant documentation in `docs/` in the **same commit** as the architectural or behavioral change it describes.
