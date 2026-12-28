# Qrim REST API Reference (Implemented Surface)

> Single source of truth: [`apps/api/openapi.json`](../apps/api/openapi.json) and generated [`@qrim/client`](../packages/client/src/schema.d.ts). Run `bun run openapi:generate` after changing any route in `apps/api/src/modules/*/routes.ts`. Interactive API documentation is served via **Scalar** (`@scalar/hono-api-reference`) at `GET /docs`.

Related documents: [System Architecture](./architecture.md) · [Backend Conventions](./conventions/backend.md) · [Project Status](./status.md)

---

## Conventions

- **Errors:** All errors return RFC 9457 `application/problem+json` (`ProblemDetailsSchema` in `@qrim/shared`) with `code`, `status`, `detail`, and `requestId`.
- **Pagination:** List endpoints accept `?cursor=<uuid>&limit=50` (`1..100`) and return `{ items: T[], nextCursor: string | null }`.
- **Authentication:** Better Auth session cookies mounted at `/api/auth/*`, bearer session tokens, and scoped Personal Access Tokens (`Authorization: Bearer qrim_pat_...`) enforced via `requireAuth()` and `requireScope(...)`. Protected `/v1/*` endpoints return `401` when unauthenticated or `403` when a PAT lacks the required scope.
- **Unicode Normalization:** All lexicon and deck text inputs are normalized to Unicode `NFC` on ingest and search.

---

## System & Input

| Method | Path | Auth | Caching | Description |
|---|---|---|---|---|
| `GET` | `/v1/health` | Public | — | Liveness check (`{ status: "ok", timestamp }`) |
| `GET` | `/v1/capabilities` | Public | `Cache-Control: public, max-age=60` | Enabled modules, limits, and feature flags |
| `GET` | `/openapi.json` | Public | — | OpenAPI 3.1.0 specification |
| `GET` | `/docs` | Public | — | Interactive Scalar API Reference UI backed by `/openapi.json` |
| `GET` | `/v1/input-mappings` | Public | `ETag` + `304`, `max-age=300` | Layered compose triggers (`?language=fr`, base-tag fallback) |

---

## Identity & Users

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` | `/api/auth/*` | Public / Session | Better Auth sign-up, sign-in, sign-out, OAuth callbacks, and session endpoints |
| `GET` | `/v1/auth/providers` | Public | List enabled OAuth providers (`github`, `google`, `Cache-Control: public, max-age=60`) |
| `GET` | `/v1/me` | Required (`profile:read`) | Caller identity + lazily created `user_profiles` record |
| `PATCH` | `/v1/me/profile` | Required (`profile:write`) | Update display name, timezone, day cutoff, and language declarations |
| `GET` | `/v1/me/export` | Required (`profile:read`) | Full single-user account portability archive (`user`, `profile`, `decks`, `smartTags`, `loadouts`, `srsCards`, `reviewLogs`) |
| `GET` | `/v1/me/tokens` | Required (`tokens:manage`) | List caller's scoped Personal Access Tokens (metadata only) |
| `POST` | `/v1/me/tokens` | Required (`tokens:manage`) | Create a scoped Personal Access Token (`qrim_pat_*`, plaintext returned once) |
| `DELETE` | `/v1/me/tokens/{id}` | Required (`tokens:manage`) | Revoke a Personal Access Token |

---

## Lexicon (`lexicon`-lite)

| Method | Path | Auth | Caching | Description |
|---|---|---|---|---|
| `GET` | `/v1/lexicon/languages` | Public | `max-age=60` | List registered languages (`bcp47Code`, `variety`, `script`) |
| `POST` | `/v1/lexicon/languages` | Required | — | Register a `(bcp47Code, variety, script)` language tuple (`409` on duplicate) |
| `GET` | `/v1/lexicon/senses` | Public | — | Search senses (`?q=`, `languageId`, `bcp47Code`, `pos`, `cefr`, `cursor`, `limit`) |
| `GET` | `/v1/lexicon/senses/{id}` | Public | `ETag` + `304`, `max-age=60` | Sense detail with lexeme, forms, concept, synonyms, examples, and pronunciations |
| `POST` | `/v1/lexicon/lexemes` | Required | — | Create lexeme + forms + senses + examples + pronunciations (links/creates `conceptSlug`) |
| `GET` | `/v1/lexicon/concepts/{id}` | Public | — | Concept detail with all linked senses across languages |

---

## Decks, Typed Facets, Smart Tags & `crds` Import

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/v1/decks` | Required | List caller's decks and public decks |
| `POST` | `/v1/decks` | Required | Create a deck |
| `GET` | `/v1/decks/{id}` | Required | Deck detail including materialized `deck_facets` counts and `cardCount` |
| `PATCH` | `/v1/decks/{id}` | Required | Update deck metadata (owner only) |
| `DELETE` | `/v1/decks/{id}` | Required | Soft-delete a deck (owner only) |
| `GET` | `/v1/decks/{id}/cards` | Required | List deck cards (optional `?smartTagId=<uuid>` boolean facet filter) |
| `POST` | `/v1/decks/{id}/cards` | Required | Add a card with typed `facets`, recompute `deck_facets`, and auto-enroll SRS cards unless `enrollSrs: false` |
| `PATCH` | `/v1/decks/{id}/cards/{cardId}` | Required | Update a card and recompute `deck_facets` |
| `DELETE` | `/v1/decks/{id}/cards/{cardId}` | Required | Soft-delete a card and recompute `deck_facets` |
| `POST` | `/v1/decks/{id}/enroll` | Required | Idempotently enroll all active cards in a deck into SRS (`{ desiredRetention?, templates? }`) |
| `GET` | `/v1/smart-tags` | Required | List caller's saved smart tag queries |
| `POST` | `/v1/smart-tags` | Required | Validate and save a boolean smart tag query (e.g. `(pos:verb AND cefr:A2) NOT user:mastered`) |
| `DELETE` | `/v1/smart-tags/{id}` | Required | Soft-delete a saved smart tag |
| `POST` | `/v1/decks/import/crds` | Required | Import a `crds` YAML deck with variant expansion (`mang[er/ez]`, `petit(e)`) and auto-enroll SRS cards unless `enrollSrs: false` |
| `POST` | `/v1/decks/import/csv` | Required | Import an RFC 4180 CSV deck with header/positional parsing, variant expansion, and auto-enroll SRS cards unless `enrollSrs: false` |
| `GET` | `/v1/decks/{id}/export` | Required | Export a deck as structured JSON bundle, Markdown table, or RFC 4180 CSV (`?format=json\|markdown\|csv`) |

### `crds` YAML Import Format

`POST /v1/decks/import/crds` accepts `{ yaml, title?, languageCode?, isPublic?, enrollSrs? }`:

```yaml
title: French Essentials
language: fr
cards:
  - term: mang[er/ez/e/eons/ent]
    translations:
      - to eat
    tags:
      - pos:verb
      - cefr:A1
      - topic:food/meals
      - grammar:fr/present
  - term: petit(e)
    translations:
      - small
    tags:
      - adjective
      - A1
```

- Bracket (`[a/b]`) and parenthesis (`(e)`) groups expand via `expandVariants()` into `acceptedAnswers`.
- Recognized `pos:*`, `cefr:*`, `topic:*`, and `grammar:*` tags map to structured `CardFacets`; unrecognized tags are preserved under `user:<tag>`.

### CSV Import & Export Format

`POST /v1/decks/import/csv` accepts `{ csv, title, description?, languageCode, isPublic?, hasHeader?, expandVariants?, enrollSrs? }`:
- **Parser:** RFC 4180 compliant parser supporting quotes, escaped `""`, CRLF/LF, and newlines inside quoted cells.
- **Header recognition (case-insensitive):** `front`/`term`, `back`/`translation`/`translations`, `tags`, `accepted_answers`.
- **Positional fallback (`hasHeader: false`):** `0=front`, `1=back`, `2=tags`, `3=accepted_answers`.
- Multiple tags or accepted answers in a cell are separated by `;`.
- Returns `422` RFC 9457 Problem Details with `{ row }` on malformed CSV rows.

`GET /v1/decks/{id}/export?format=json|markdown|csv`:
- `json`: Structured `DeckExportBundle` (`deck`, `cards`, `facets`, `exportedAt`).
- `markdown`: YAML frontmatter (`title`, `languageCode`, `exportedAt`) + GFM Markdown table.
- `csv`: RFC 4180 CSV (`front,back,tags,accepted_answers`) capable of lossless round-trip re-import via `POST /v1/decks/import/csv`.

---

## SRS (FSRS-6 Scheduling, Sibling Burying & Append-Only `review_log`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/v1/srs/due` | Required | List due SRS cards ordered by `dueAt` (excludes suspended cards and buried siblings; supports `?deckId=`, `?skillTemplate=`, `?direction=`, `?includeNew=`, `?asOf=`, `?cursor=`, `?limit=`) |
| `GET` | `/v1/srs/cards` | Required | List caller's SRS cards with cursor pagination and filters |
| `POST` | `/v1/srs/cards` | Required | Create a direction-separated SRS card (`409` on duplicate `(targetItemType, targetItemId, skillTemplate, direction)`) |
| `POST` | `/v1/srs/cards/enroll` | Required | Idempotently enroll a target item into direction-separated SRS cards (defaults to `receptive_recall` `l2_to_l1` + `productive_typed` `l1_to_l2`) |
| `GET` | `/v1/srs/cards/{id}` | Required | Get card FSRS-6 state, current retrievability, and 4-grade interval preview |
| `PATCH` | `/v1/srs/cards/{id}` | Required | Update card `suspended`, `desiredRetention`, or manual `buriedUntil` |
| `DELETE` | `/v1/srs/cards/{id}` | Required | Soft-delete a card while preserving immutable `review_log` history |
| `POST` | `/v1/reviews/batch` | Required | Idempotent batch review submission deduplicated on `reviewId` (`ON CONFLICT (review_id) DO NOTHING`), applying FSRS-6 updates and burying siblings until next study day |
| `GET` | `/v1/reviews` | Required | List append-only `review_log` history (`?cardId=`, `?since=`, `?until=`, `?order=asc\|desc`, `?cursor=`, `?limit=`) |
| `GET` | `/v1/reviews/export` | Required | Export caller's immutable `review_log` history in JSONL or RFC 4180 CSV (`?format=jsonl\|csv`) with `Content-Disposition` attachment filename |
| `GET` | `/v1/srs/stats` | Required | Queue counts, state breakdown, and `fsrs-rs` WASM optimization readiness (`>= 1,000` scheduled reviews) |

### Loadouts

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/v1/loadouts` | Required | List saved training loadouts for the authenticated user (cursor-paginated, pinned first) |
| `GET` | `/v1/loadouts/today` | Required | Get the built-in `"Today"` auto-loadout configuration |
| `POST` | `/v1/loadouts` | Required | Create a named training loadout preset (`sources`, `filters`, `session` config; validates smart-tag/facet expressions) |
| `GET` | `/v1/loadouts/{id}` | Required | Get a loadout by UUID or slug (private loadouts require ownership; public loadouts are readable by any authenticated user) |
| `PATCH` | `/v1/loadouts/{id}` | Required | Update a saved loadout |
| `DELETE` | `/v1/loadouts/{id}` | Required | Soft-delete a saved loadout |
| `GET` | `/v1/loadouts/{id}/due` | Required | Assemble due SRS cards matching a loadout (pass `id=today` for the built-in `"Today"` auto-loadout; applies deck, mode, direction, smart-tag/facet filters, `maxNew`/`maxReviews`, optional contrast interleaving, and hydrates `content` + 4-grade FSRS-6 `preview`) |

---

## Courses (`courses` Compiler, Bidirectional Graph & CEFR Competence)

| Method | Path | Auth | Caching | Description |
|---|---|---|---|---|
| `POST` | `/v1/courses/bundles` | Required | — | Parse `qrim.yaml` + Markdown file map via `@qrim/markdown`, validate `:theory[...]{ref}`, exercise, and unit file references (`422` diagnostics on broken refs), persist immutable `course_revision` + compiled ProseMirror JSONB nodes inside a DB transaction, and write a `course.compiled` outbox event |
| `GET` | `/v1/courses` | Public | `ETag` + `304`, `max-age=60` | List published courses with cursor pagination (`?targetLanguage=`, `?cursor=`, `?limit=`) |
| `GET` | `/v1/courses/{slugOrId}` | Public | `ETag` + `304`, `max-age=60` | Course tree: metadata, active revision, CEFR can-dos, units/lessons, and theory node summaries |
| `GET` | `/v1/courses/{slugOrId}/lessons/{lessonSlug}` | Public | `ETag` + `304`, `max-age=60` | Compiled lesson ProseMirror JSONB doc, `{#block-id}` anchors, linked theory previews, and inline exercises enriched with `theory` summaries |
| `GET` | `/v1/courses/{slugOrId}/theory/{theorySlug}` | Public | `ETag` + `304`, `max-age=60` | Compiled theory node doc, back-referenced `exercises[]` for `"Practice this"` launching, and `referencedByLessons[]` |
| `POST` | `/v1/courses/{slugOrId}/lessons/{lessonSlug}/progress` | Required | — | Record attempted inline exercise IDs, `walkthroughCompleted`, and optional `enrollSrs: true` via `SrsService.enrollTarget` |
| `GET` | `/v1/courses/{slugOrId}/competence` | Required | — | Deterministic CEFR lesson & can-do competence (`not_started` / `in_progress` / `covered` / `demonstrated`): `covered` requires walkthrough + 100% inline exercises attempted; `demonstrated` requires `covered` + `>= 80%` linked SRS items at `state === "review"` with `stability >= 3` days or a scheduled review log with `rating >= 3` and `scheduledIntervalDays >= 1` |

### Annotations & Personal Notebook Chapters (`annotations` module)

> Personal annotations sit **beside** canonical course blocks (`ADR-0014`, `#block-id` primary + W3C `TextQuoteSelector` fallback). Inline 3-way theory overlays remain parked in `IDEA-002`.

| Method | Path | Auth | Scope | Description |
|---|---|---|---|---|
| `GET` | `/v1/annotations` | Required | — | List caller's annotations (`targetType`, `targetId`, `kind`, `cursor`, `limit`) |
| `POST` | `/v1/annotations` | Required | — | Create a `bookmark`, `highlight`, or side-by-side `note` with `{#block-id}` / `TextQuoteSelector` and auto-extracted `[[type:id]]` outbound links |
| `PATCH` | `/v1/annotations/{id}` | Required | — | Update caller-owned annotation anchor, `noteMarkdown`, or `outboundLinks` (`403` on cross-user access) |
| `DELETE` | `/v1/annotations/{id}` | Required | — | Soft-delete caller-owned annotation (`204`) |
| `GET` | `/v1/annotations/backlinks` | Required | — | List caller's annotations whose `outboundLinks` reference `targetType` + `targetId` |
| `GET` | `/v1/courses/{courseId}/chapters` | Required | — | List caller's personal notebook chapters pinned beside course units |
| `POST` | `/v1/courses/{courseId}/chapters` | Required | — | Create a personal notebook chapter (compiles Markdown to ProseMirror JSONB; `409` on duplicate slug) |
| `PATCH` | `/v1/courses/{courseId}/chapters/{chapterId}` | Required | — | Update caller-owned personal notebook chapter (`markdownSource` recompiles `compiledDoc`) |
| `DELETE` | `/v1/courses/{courseId}/chapters/{chapterId}` | Required | — | Soft-delete caller-owned personal notebook chapter (`204`) |
