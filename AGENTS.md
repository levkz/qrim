# AGENTS.md

Instructions for AI coding agents and human contributors working in **Qrim**.

## Stack Summary

- **Language:** Strict **TypeScript only** across all apps, packages, scripts, and config files (zero raw `.js`, `.mjs`, or `.cjs` files).
- **Runtime & Package Manager:** Bun (`bun run`, `bun test`).
- **Backend (`apps/api`):** Hono + `@hono/zod-openapi` (OpenAPI 3.1 REST + SSE), Drizzle ORM + PostgreSQL 17 (`pgvector`, `pg_trgm`), `pg-boss` job queue, Better Auth, `ts-fsrs` / `fsrs-rs` (WASM), Biome.
- **Frontend (`apps/web`):** Thin Nuxt 4 (Vue 3, Nuxt UI v4 + Tailwind CSS v4 per `ADR-0012`, hybrid SSR for public catalog/lexicon, SPA for `/app/**`), TanStack Query (`@tanstack/vue-query`), Pinia (UI state only), IndexedDB offline review queue, TipTap (MIT core).
- **Shared Packages (`packages/*`):** `@qrim/shared`, `@qrim/client`, `@qrim/markdown`, `@qrim/input-mapping`.

---

## Read Before Editing

| Scope | Required Reading |
|---|---|
| **Current progress & task queue** | [`docs/status.md`](docs/status.md) + `bun run pm:list` |
| **Any code or config** | [`docs/conventions/typescript.md`](docs/conventions/typescript.md) |
| **`apps/api/**`** | [`docs/conventions/backend.md`](docs/conventions/backend.md) |
| **`apps/web/**`** | [`docs/conventions/frontend.md`](docs/conventions/frontend.md), [`docs/design-system.md`](docs/design-system.md), and matching [`docs/specs/<screen>/`](docs/specs/README.md) (`spec.md`, `states.md`, and `layout.png` if present) |
| **System design & modules** | [`docs/architecture.md`](docs/architecture.md) |
| **Product scope & parked ideas** | [`docs/vision.md`](docs/vision.md), [`docs/plan.md`](docs/plan.md), [`docs/ideas/README.md`](docs/ideas/README.md) |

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
- **Never edit `main` directly during automated runs.** Automated agents must claim a GitHub Issue and work inside an isolated git worktree (`.worktrees/issue-<N>`).
- **Never build or scaffold parked post-v1 ideas.** Anything in [`docs/ideas/`](docs/ideas/README.md) with `status: parked` (plugins, marketplace, Git PR UIs, inline 3-way theory overlays, pronunciation DSP, AI chat) is strictly out of scope.
- **Never add gamification dark patterns.** No streak flames, XP bars, leaderboards, gems, or celebratory confetti (follow [`docs/vision.md` §5](docs/vision.md#5-what-qrim-is--and-is-not) and [`docs/design-system.md`](docs/design-system.md)).
- **Never ship desktop-only or auto-advancing UX traps.** Follow [`ADR-0013`](docs/adr/0013-touch-first-keyboard-layered-ux.md) (touch-first `>= 44px` layouts with desktop keyboard shortcuts layered on top), [`ADR-0014`](docs/adr/0014-side-by-side-notes-and-theory-split-pane.md) (non-modal `TheorySplitPane` + personal `SideNoteCard` notes *beside* canonical text), and never auto-advance on wrong or accent-warned typed answers.
- **Never invent ad-hoc UI styling or raw learner-facing syntax.** Assemble UI exclusively from Nuxt UI v4 (`ADR-0012`) and the approved component kit / `@theme` tokens in [`docs/design-system.md`](docs/design-system.md); hide raw Markdown, YAML, and UUIDs from learners.

---

## Hybrid Roadmap & Automated Agent Workflow (`scripts/pm.ts`)

Unattended macOS daily runners (`agy` + OpenCode LaunchAgents, prompts, and install steps) are versioned and documented in [`scripts/automation/README.md`](scripts/automation/README.md).

Qrim uses a **hybrid project management model**:
- **[`docs/plan.md`](docs/plan.md):** High-level Phases (`P0`–`P7`), validation hypotheses, exit criteria, and settled/open architectural decisions.
- **GitHub Issues + GitHub Projects v2 (`Qrim Agent Roadmap`):** Atomic, single-PR engineering slices created with [`.github/ISSUE_TEMPLATE/agent-task.yml`](.github/ISSUE_TEMPLATE/agent-task.yml) and orchestrated via `scripts/pm.ts`.

### Tier Labels & Model Routing

| GitHub Label | Plan Marker | Meaning | Runner & Model Routing |
|---|---|---|---|
| `tier:difficult` | `[difficult]` | Complex architectural, algorithmic, schema/migration, or multi-layer slice | **Antigravity** (`--agent=antigravity`) → delegate via `invoke_subagent` (`TypeName: "self"`, `Model: "pro"`) |
| `tier:standard` | *(untagged)* | Standard single-module engineering slice | **Antigravity** (`--agent=antigravity`) → handle directly on active/default model |
| `tier:minor` | `[minor]` | Small, isolated, or mechanical slice | **OpenCode** (`--agent=opencode`) or `Model: "flash"` |
| `tier:human` | `[human]` | Discovery interviews, outreach, external-repo tasks, or manual ops | **Human only** — always skipped by automated runners |

### Deterministic Agent Execution Lifecycle

When picking up work in an automated run (`antigravity` or `opencode`):

1. **Select next unblocked task (or resume existing in-progress worktree):**
   - Run `bun run pm:next --agent=antigravity --json` (or `--agent=opencode --json`).
   - `pm:next` automatically resumes any open `status:in-progress` issue already owned by that agent, or picks the lowest-(phase, issueNumber) `status:ready` non-epic issue whose `Blocked by: #N` dependencies are all `CLOSED`. If `action === "idle"`, report and exit cleanly.
2. **Claim & isolate in a Git worktree:**
   - Run `bun run pm:claim <issueNumber> --agent=antigravity` (creates `.worktrees/issue-<N>` on branch `feat/<N>-<slug>`, copies `.env`, installs workspace links, and marks the issue `status:in-progress`).
   - Read the full issue contract with `gh issue view <issueNumber>`. Perform **all** file edits, codegen, and commits strictly inside `.worktrees/issue-<N>`.
3. **Plan → Spec Check → Implement, verify & update docs inside the worktree:**
   - Before writing code, draft a 5–8 bullet implementation mini-plan cross-checking the issue's allowed touchpoints, OpenAPI schemas, and (for UI tasks) the matching [`docs/specs/<screen>/`](docs/specs/README.md) states and anti-patterns.
   - If Drizzle schemas changed: run `bun run db:generate` inside the worktree.
   - Run `bun run verify` inside the worktree (regenerates OpenAPI + `@qrim/client`, applies Drizzle migrations against Postgres, runs strict `typecheck`, Biome `lint`, all backend/package/script tests, and `@qrim/web` Vitest tests).
   - Update [`docs/status.md`](docs/status.md), [`docs/api.md`](docs/api.md) (if HTTP routes changed), and [`docs/plan.md`](docs/plan.md) (when completing an epic/milestone bullet) in the **same commit / PR**, then re-run `bun run verify`.
4. **Commit & land via CI-gated Pull Request:**
   - Stage and commit cleanly inside `.worktrees/issue-<N>` (`feat(<scope>): <summary> (#<issueNumber>)`).
   - Run `bun run pm:pr <issueNumber> --summary="..."` to push the branch, open a PR (`Closes #<issueNumber>`), queue squash auto-merge gated on GitHub Actions CI, and clean up the worktree.
5. **Fail-Fast Blocker Protocol (never pollute `main`):**
   - If the issue specification has an unresolvable contradiction or `bun run verify` still fails after 2 focused repair attempts, run `bun run pm:block <issueNumber> --reason="<exact failure or decision needed>"`. This comments on the issue, transitions it to `status:blocked`, deletes the worktree, and keeps `main` clean.

---

## Verification Checklist

Every PR and local slice must pass **`bun run verify`** before opening/merging a PR:

1. `bun run openapi:generate` — `apps/api/openapi.json` and `@qrim/client` are up to date (and `oasdiff` passes without unintended breaking changes).
2. `bun run db:migrate` — all committed Drizzle SQL migrations (`bun run db:generate`) apply cleanly on PostgreSQL 17 (`pgvector`).
3. `bun run typecheck` — zero TypeScript errors across root `scripts/`, `packages/*`, `apps/api`, and `apps/web`.
4. `bun run lint` — Biome formatting and lint rules pass with zero warnings/errors.
5. `bun run test` (plus `bun --filter @qrim/web test` once web tests exist) — all unit, composable, and live-Postgres integration tests pass.
6. Update [`docs/status.md`](docs/status.md), [`docs/api.md`](docs/api.md), and relevant docs in `docs/` in the **same commit/PR**.
