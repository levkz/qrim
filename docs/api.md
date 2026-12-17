# Qrim REST API Reference (Implemented Surface)

> Single source of truth: [`apps/api/openapi.json`](../apps/api/openapi.json) and generated [`@qrim/client`](../packages/client/src/schema.d.ts). Run `bun run openapi:generate` after changing any route in `apps/api/src/modules/*/routes.ts`.

Related documents: [System Architecture](./architecture.md) · [Backend Conventions](./conventions/backend.md) · [Project Status](./status.md)

---

## Conventions

- **Errors:** All errors return RFC 9457 `application/problem+json` (`ProblemDetailsSchema` in `@qrim/shared`) with `code`, `status`, `detail`, and `requestId`.
- **Pagination:** List endpoints accept `?cursor=<uuid>&limit=50` (`1..100`) and return `{ items: T[], nextCursor: string | null }`.
- **Authentication:** Better Auth session cookies mounted at `/api/auth/*`. Protected `/v1/*` endpoints return `401` when unauthenticated.
- **Unicode Normalization:** All lexicon and deck text inputs are normalized to Unicode `NFC` on ingest and search.

---

## System & Input

| Method | Path | Auth | Caching | Description |
|---|---|---|---|---|
| `GET` | `/v1/health` | Public | — | Liveness check (`{ status: "ok", timestamp }`) |
| `GET` | `/v1/capabilities` | Public | `Cache-Control: public, max-age=60` | Enabled modules, limits, and feature flags |
| `GET` | `/openapi.json` | Public | — | OpenAPI 3.1.0 specification |
| `GET` | `/v1/input-mappings` | Public | `ETag` + `304`, `max-age=300` | Layered compose triggers (`?language=fr`, base-tag fallback) |

---

## Identity & Users

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` | `/api/auth/*` | Public / Session | Better Auth sign-up, sign-in, sign-out, and session endpoints |
| `GET` | `/v1/me` | Required | Caller identity + lazily created `user_profiles` record |
| `PATCH` | `/v1/me/profile` | Required | Update display name, timezone, day cutoff, and language declarations |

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
| `POST` | `/v1/decks/{id}/cards` | Required | Add a card with typed `facets` and recompute `deck_facets` |
| `PATCH` | `/v1/decks/{id}/cards/{cardId}` | Required | Update a card and recompute `deck_facets` |
| `DELETE` | `/v1/decks/{id}/cards/{cardId}` | Required | Soft-delete a card and recompute `deck_facets` |
| `GET` | `/v1/smart-tags` | Required | List caller's saved smart tag queries |
| `POST` | `/v1/smart-tags` | Required | Validate and save a boolean smart tag query (e.g. `(pos:verb AND cefr:A2) NOT user:mastered`) |
| `DELETE` | `/v1/smart-tags/{id}` | Required | Soft-delete a saved smart tag |
| `POST` | `/v1/decks/import/crds` | Required | Import a `crds` YAML deck with variant expansion (`mang[er/ez]`, `petit(e)`) |

### `crds` YAML Import Format

`POST /v1/decks/import/crds` accepts `{ yaml, title?, languageCode?, isPublic? }`:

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
