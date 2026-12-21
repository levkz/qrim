# Qrim System Architecture

> Technical blueprint for a self-hostable, API-first, Unified TypeScript modular-monolith language learning platform designed to scale from single-player study to community courses, plugins, and a marketplace.

Related documents: [AGENTS.md](../AGENTS.md) · [Conventions](./conventions/typescript.md) ([Backend](./conventions/backend.md) · [Frontend](./conventions/frontend.md)) · [Product Vision](./vision.md) · [Feature Catalog](./features.md) · [Execution & Validation Plan](./plan.md) · [Evidence-Based Research](./research/language-learning-techniques.md)

---

## 1. Goals and Constraints

- **Strict API / client separation:** Every capability is exposed via a typed OpenAPI 3.1 REST API before any UI consumes it. The official web app has zero privileged database or internal access—third-party apps (e.g., mobile clients, a `crds`-compatible TUI, AI agents) can pick and choose endpoints freely.
- **Self-hostable from day one:** Runs locally or on a small VPS via `docker compose` (**Bun** API + PostgreSQL + optional MinIO) with embedded database migrations.
- **Local-first, offline-friendly reviewing:** SRS reviews are append-only events; in Phase 1, the Nuxt client caches active sessions in **IndexedDB**, runs `ts-fsrs` locally, and syncs `review_log` batches idempotently behind thin Vue composables (`useDecks`, `useNotes`, `useReviewSession`) so upgrading to local SQLite/OPFS or PowerSync later stays isolated.
- **Scale without premature microservices:** Start as a cleanly bounded TypeScript modular monolith (**Bun + Hono + Drizzle + PostgreSQL + `pg-boss`**), scaling horizontally through read replicas, caching, job queues, and selective extraction only when bottlenecks are measured.
- **Decided stack:** Qrim adopts **Unified TypeScript (Bun + Hono + Drizzle + OpenAPI 3.1 + PostgreSQL + Better Auth + Thin Nuxt 4 + TipTap)** after reviewing and replacing the initial Go/ConnectRPC skeleton (see [Decided Stack & Architectural Review](#decided-stack--architectural-review)).

---

## Decided Stack & Architectural Review

> **Status: Decided (`ADR-0000`) — Archetype 1 (Unified TypeScript + OpenAPI 3.1 + PostgreSQL).** The repository originally started as a minimal Go + ConnectRPC + Buf + `sqlc` + Redis skeleton; below is the architectural review comparing that baseline against alternatives and recording why Qrim switched.

The current repository skeleton makes several strong choices (especially **PostgreSQL** and contract-first APIs) alongside a few choices that create unnecessary friction for a community-extensible, Markdown-heavy, offline-friendly language platform.

### 1. Backend Language: Go vs. Full-Stack TypeScript vs. Rust

- **What works in Go:** Compiles to a single static binary with low RAM usage (ideal for self-hosting), mature concurrency, and enables direct reuse of pure-Go packages from `crds` (`internal/mapping` compose triggers, `internal/fuzzy` Levenshtein grading, YAML deck parsing).
- **Where Go hurts Qrim:**
  1. **Markdown / ProseMirror split-brain:** Course authoring, Extended Markdown (`remark-directive`), and TipTap/ProseMirror JSON serialization all live in the JavaScript/TypeScript ecosystem. A Go backend must either run a Node/Bun sidecar worker or maintain fragile dual AST parsers.
  2. **FSRS-6 optimizer gap:** The reference FSRS-6 parameter optimizer lives in Rust (`fsrs-rs`, WASM-capable) and official TypeScript (`ts-fsrs`), whereas Go's `go-fsrs` community port trails behind on parameter fitting.
  3. **Contributor surface:** Open-source contributors building rich-text blocks, exercise schemas, and plugins skew heavily toward TypeScript.

| Option | Pros | Cons |
|---|---|---|
| **A. Refined Go** (`go` + `wazero` WASM for `fsrs-rs` + Bun/Node compiler worker) | Single-binary self-hosting; low memory; reuses `crds` Go packages directly | Two-language build/runtime for Markdown compilation & web schemas |
| **B. Full-stack TypeScript** (Bun or Node + Hono/Fastify + Drizzle/Kysely) | Zero AST/schema split-brain (shared Zod schemas across API, Markdown compiler, TipTap, & plugins); native `ts-fsrs` + `fsrs-rs` WASM; largest OSS contributor pool | Slightly higher baseline memory; requires re-implementing `crds` mapping/fuzzy (~200 LOC, trivial) |
| **C. Rust** (Axum + SQLx + `wasmtime`) | Native `fsrs-rs` optimizer & first-class WASM sandbox; single binary | Steepest contributor barrier; slower solo iteration; still needs JS for ProseMirror ASTs |

**Decision:** **Selected Option B (Full-stack TypeScript)** to eliminate AST/schema split-brain across Markdown compilation, ProseMirror/TipTap, Zod exercise validation, and `ts-fsrs` / `fsrs-rs` WASM while maximizing open-source contributor velocity. (The ~200 LOC `crds` compose-mapping and Levenshtein logic is ported cleanly to `@qrim/input-mapping`.)

### 2. API Protocol: ConnectRPC + Protobuf vs. OpenAPI 3.1 REST

- **What works in ConnectRPC:** Strong contract enforcement (`buf breaking`), multi-language codegen, and support for gRPC/gRPC-Web/JSON-HTTP on one handler.
- **Where ConnectRPC hurts Qrim:**
  1. **Third-party & scripting friction:** Qrim explicitly wants hobbyists to build custom clients and scripts. Proto3 JSON conventions (64-bit ints serialized as strings, omitted zero-value fields, `FieldMask` syntax) and RPC-style `POST` endpoints feel awkward in `curl`, Python scripts, and browser DevTools.
  2. **Weak HTTP/CDN caching:** RPC `POST` requests bypass standard HTTP `GET` + `ETag` / `Cache-Control` semantics, which are ideal for caching compiled courses, lexicon lookups, and audio manifests on a CDN.
  3. **Boilerplate tax:** Maintaining 3-layer struct conversions (`proto` ↔ `domain` ↔ `sqlc`) slows schema evolution during early product discovery.
- **Better alternative — OpenAPI 3.1 (REST + JSON + SSE):** Frameworks like **Huma** (Go) or **Hono + Zod OpenAPI** (TypeScript) generate strict OpenAPI 3.1 specs directly from handler types, producing typed clients (`openapi-typescript`, `oapi-codegen`, Swift/Python SDKs) while retaining native `GET` CDN caching, clean JSON, and **Server-Sent Events (SSE)** for streaming AI chat.

**Decision:** **Adopted OpenAPI 3.1 REST + SSE** (via Hono + Zod OpenAPI), replacing ConnectRPC/Protobuf.

### 3. Database, Caching & Offline Sync

- **Decision (MVP Sync & Caching):** Keep **PostgreSQL** (`pg_trgm`, `pgvector`, JSONB facets, partitioned `review_log`, `pg-boss` job queue) via **Drizzle**, and **drop Redis (`REDIS_URL`) from MVP**. For Phase 1 offline support, use an **IndexedDB offline review queue** (`ts-fsrs` local scheduling + idempotent `POST /v1/reviews/batch`), isolated behind thin Vue composables (`useDecks`, `useNotes`, `useReviewSession`). Keeping UUIDv7 PKs, `user_id` ownership columns, and idempotent writes leaves a clean upgrade path to full local SQLite/OPFS sync cursors or PowerSync/ElectricSQL later.

### 4. Frontend: Nuxt 4 / Vue 3 vs. Astro + Islands / React

- **What works in Nuxt 4:** Great DX, TypeScript ergonomics, and SSR/SEO for public course catalogs and community lexicon pages (essential for organic search discovery of less-taught languages).
- **Where Nuxt can go wrong:** Nuxt's Nitro server layer often tempts teams to place database queries or auth logic inside frontend server routes—breaking strict API separation and adding a mandatory Node SSR container for self-hosters. Additionally, the TipTap/ProseMirror and open-source contributor ecosystems skew somewhat toward React.
- **Alternatives:**
  - **Thin Nuxt 4 (Hybrid):** SSR strictly for public catalog/lexicon routes (calling only the public API), SPA/PWA mode for `/app/*` workspace/SRS routes, zero business logic in Nitro.
  - **Astro (public SEO) + interactive islands (Vue, React, or Svelte):** Lighter public bundle and clear separation between static/SSR marketing/lexicon pages and the interactive study app.
  - **React / Vite SPA (+ lightweight SSR if needed):** Maximizes contributor familiarity and ProseMirror/editor library support.
- **Decision:** **Thin Nuxt 4 (Hybrid mode)** — SSR strictly for public catalog/lexicon routes (calling only the public Hono API), client-side SPA for `/app/*` workspace/SRS routes, and **zero business logic in Nitro**. Tier 2 UI/exercise plugins remain framework-agnostic (Web Components inside sandboxed iframes).

### 5. Original Data Model

The skeleton's single flat `courses (id, title, description, author_id)` table cannot represent Git-style diffs/PRs, pinned lexicon revisions, synonyms across languages, or user theory overlays. Sections 4 and 5 below replace it with the 4-layer content model and relational lexicon.

### 6. Cohesive Stack Archetypes (Summary)

| Archetype | Stack | Best When |
|---|---|---|
| **1. Unified TypeScript (Decided)** | **Bun** + **Hono (Zod OpenAPI 3.1)** + **PostgreSQL** (**Drizzle**, `pg-boss`) + **Better Auth** + `ts-fsrs` / `fsrs-rs` WASM + **Thin Nuxt 4 (Hybrid)** + **TipTap (MIT)** + IndexedDB review queue | Minimizing context switching, sharing Markdown/ProseMirror/exercise schemas directly, fast single-runtime DX |
| **2. Refined Go + OpenAPI (Alternative)** | **Go** + **Huma (OpenAPI 3.1)** + **PostgreSQL** (`pgx/v5`, `sqlc`, `goose`, River) + `wazero` (`fsrs-rs` WASM) + thin Nuxt 4 / Astro *(drops ConnectRPC & Redis)* | Single-binary self-hosting, low RAM footprint, and direct reuse of `crds` Go packages |
| **3. Original Skeleton (Rejected)** | Go + ConnectRPC/Protobuf + PostgreSQL + Redis + Nuxt 4 | Team already strongly prefers Buf/ConnectRPC and accepts REST/curl friction and a JS Markdown worker |

---

## 2. System Context

```mermaid
flowchart LR
    subgraph Clients["Clients (Zero Privileged Access)"]
        Web["Nuxt 4 / Vue 3 Web App"]
        TUI["crds TUI Client (Go)"]
        Mobile["Future Mobile / 3rd-Party Clients"]
        MCP["MCP Server (AI Agents: Claude, Gemini)"]
    end

    API["OpenAPI 3.1 REST + SSE Gateway"]

    subgraph Core["Qrim TypeScript Modular Monolith (Bun + Hono)"]
        Modules["Feature Modules (apps/api/src/modules/*)"]
        Outbox["Transactional Outbox"]
        Worker["pg-boss Background Worker"]
        Plugins["WASM Sandbox (WebAssembly / Extism)"]
        AI["AI Gateway"]
    end

    subgraph Infra["Infrastructure & Storage"]
        PG["PostgreSQL (+pgvector, pg_trgm)"]
        S3["S3 Object Storage (MinIO / R2)"]
        Git["Git Course Storage"]
        Cache["Optional Cache (Later: Valkey / Redis)"]
        Search["Search Engine (Later: Meilisearch / Typesense)"]
    end

    Web --> API
    TUI --> API
    Mobile --> API
    MCP --> API
    API --> Modules
    Modules --> PG
    Modules -.-> Cache
    Modules --> S3
    Modules --> Git
    Modules --> Outbox
    Outbox --> Worker
    Worker --> PG
    Worker --> AI
    Worker --> Search
    Modules --> Plugins
```

---

## 3. Backend Modules (`apps/api/src/modules/<module>`)

Qrim follows a feature-oriented modular monolith layout: each domain lives in `apps/api/src/modules/<feature>/` with `routes.ts` (Hono OpenAPI transport), `service.ts` (business logic), `repository.ts` (SQL persistence via **Drizzle**), and `schema.ts` (Zod contracts).

| Module | Responsibility | Key Dependencies |
|---|---|---|
| `identity` | Sessions, passwords/magic links, OAuth, API tokens, bot accounts | `users` |
| `users` | Profiles, preferences, timezone/day-cutoff, language declarations | — |
| `lexicon` | Languages/varieties/scripts, lexemes, forms, senses, concepts, examples, pronunciation | `identity`, `media` |
| `decks` | Deck CRUD, YAML/`apkg` import & export, deck-tag aggregates | `lexicon` |
| `srs` | Cards, FSRS-6 scheduling, append-only `review_log`, retention stats, optimization jobs | `lexicon`, `decks` |
| `loadouts` | Saved training presets (sources, facet filters, mode, SRS knobs) | `decks`, `lexicon` |
| `courses` | Compiled course trees, CEFR can-dos, units, theory↔exercise graph | `repos`, `lexicon` |
| `repos` | Git repository management, webhooks, compilation pipeline triggers | `media` |
| `annotations` | Bookmarks, highlights, linked notes, local overlays, custom chapters | `courses`, `lexicon` |
| `community` | Suggested edits, change requests/PRs, votes, discussions, per-language reputation | `identity`, `lexicon`, `courses` |
| `marketplace` | Paid/free listings, access entitlements, payouts, ratings/reviews | `courses`, `plugins`, `identity` |
| `plugins` | Plugin registry, manifest permissions, capability discovery, WASM execution | `identity` |
| `ai` | Provider abstraction (BYOK/Ollama/hosted), prompt registry, RAG tools, provenance | `lexicon`, `courses`, `community` |
| `search` | Faceted search over lexicon, courses, theory, decks (`pg_trgm`/`pgvector` → external) | `lexicon`, `courses` |
| `media` | Signed upload URLs, audio/image metadata, license/provenance tracking | S3 |
| `input` | Compose trigger mappings (`e/` → `é`), keyboard layouts, transliteration rules | `lexicon` |
| `notifications` | Review reminders (respectful), PR/correction alerts, digests | `users`, `community` |

**Module boundary rule:** Modules communicate across boundaries **only via TypeScript service interfaces**, never by querying another module's SQL tables directly. Asynchronous side effects (recomputing `deck_tags`, indexing embeddings, compiling courses, running FSRS optimization) use a **transactional outbox** table in PostgreSQL consumed by **`pg-boss`** (a Postgres-backed job queue), guaranteeing at-least-once delivery without adding Redis, Kafka, or RabbitMQ for MVP.

---

## 4. Content Layers & Resolution Model

To support a shared community dictionary, opinionated structured courses, personal decks, and user-owned local edits without data duplication or destructive overwrites, Qrim separates content into four layers:

```mermaid
flowchart TB
    L1["Layer 1: Global Community Lexicon (Lexemes, Senses, Concepts, Examples)"]
    L2["Layer 2: Course Repositories (Pinned Lexicon Revision + Curriculum + Theory + Course Overrides)"]
    L3["Layer 3: Decks (Collections of Sense Refs + Course/User Cards)"]
    L4["Layer 4: User Workspace (Progress/Revlog + Personal Notes + Local Lesson Overlays + Own Chapters)"]

    L1 -->|"pinned revision + optional overrides"| L2
    L1 -->|"sense references"| L3
    L2 -->|"ships curated decks"| L3
    L2 -->|"annotated or patched locally"| L4
    L3 -->|"scheduled & grouped via Loadouts"| L4
```

**Resolution precedence when rendering an item to a learner:**

1. **User overlay** (personal edits, added mnemonics, local theory patches) — *highest priority*
2. **Course override** (e.g., an A1 course intentionally narrows `sense` glosses or customizes an example for pedagogical level)
3. **Lexicon canonical** (the pinned revision referenced by the course, or live canonical for ad-hoc study)

Courses pin a lexicon revision (or snapshot) just like a lockfile in software engineering, ensuring an external community edit never unexpectedly breaks a live lesson or invalidates an exercise's accepted answers.

---

## 5. Lexicon Model (Solving Synonyms & Multi-Script Languages)

In the earlier `crds` terminal app, each entry stored a single `term` string and a flat `translations` list—making true synonyms, polysemy (one word with distinct meanings), and inflected forms hard to model or grade accurately. Qrim adopts a relational lexical graph inspired by WordNet and Wikidata Lexemes:

```mermaid
erDiagram
    LANGUAGE ||--o{ LEXEME : "contains"
    LEXEME ||--o{ FORM : "inflects into"
    LEXEME ||--o{ SENSE : "has meaning"
    CONCEPT ||--o{ SENSE : "groups synonyms & translations"
    SENSE ||--o{ EXAMPLE_SENSE : "illustrated by"
    EXAMPLE ||--o{ EXAMPLE_SENSE : "links"
    LEXEME ||--o{ PRONUNCIATION : "recorded as"
    FORM ||--o{ PRONUNCIATION : "recorded as"

    LANGUAGE {
        string bcp47_code
        string variety
        string script
    }
    LEXEME {
        uuid id
        string lemma
        string pos
        jsonb attributes
    }
    FORM {
        uuid id
        string surface
        jsonb features
    }
    SENSE {
        uuid id
        uuid concept_id
        string gloss
        string register
    }
    CONCEPT {
        uuid id
        string domain_note
    }
    EXAMPLE {
        uuid id
        string text
        string provenance
        string license
    }
```

### Core Entities

- **`language`:** Identified by BCP-47 tag plus explicit `variety`/`dialect` and `script` fields (e.g., `sr-Latn`, `sr-Cyrl`, `qu-PE-Cusco`). Unicode normalization (`NFC`) is applied consistently on ingest and matching.
- **`lexeme`:** A canonical dictionary headword (`lemma`), `language_id`, part of speech (`pos`), and language-typed attributes (e.g., grammatical gender, transitivity, inflection class). Multi-word collocations and lexical chunks are first-class `lexeme` rows (`pos: collocation`).
- **`form`:** Surface forms of a lexeme (`surface` + grammatical feature tags like `tense=present, person=1p`). Supports highly inflected and agglutinative languages.
- **`sense`:** One distinct meaning of a lexeme, carrying a gloss/definition, optional domain/register, and frequency rank.
- **`concept` (Interlingual Sense Set):** An abstract meaning node.
  - **Synonyms** within one language = distinct `sense` rows (belonging to different `lexeme`s) that point to the same `concept_id`.
  - **Translations** across languages = `sense` rows in L1 and L2 pointing to the same `concept_id`, supplemented by direct `sense_link` edges with equivalence strength (`exact`, `near`, `partial`) when concepts do not align 1:1 across cultures.
- **`example`:** Sentence + translation(s) + audio reference + `provenance` (`human`, `tatoeba`, `ai_unverified`, `course`) + `license` (`CC BY-SA 4.0`, `CC BY 2.0`, `CC0`, `proprietary`). Linked to the specific `sense`s it demonstrates.
- **`pronunciation`:** IPA transcription, phonological tags, speaker ID, accent/variety, and audio asset URL (supporting multiple speakers per term for High Variability Phonetic Training).

### Authoring Shorthand & Typing Grading

- **Variant expansion preserved:** `crds`-style authoring syntax (`mang[er/ez/e/ons/ent]`, `petit(e)`) remains valid in YAML deck imports and course authoring files; the compiler expands it into `form` rows or accepted-answer lists.
- **Typing exercise grading:** Accepted answers are computed as: all target-language `lexeme` lemmas (and specified `form`s) linked to the prompted `sense`'s `concept`, unioned with any course-level overrides or explicit `accepted_answers`. Grading retains `crds`'s Levenshtein distance scoring (`Exact` → Good, `Similarity ≥ 0.7` → Hard, below → Again) and `approximate` (accent-stripped, with a UI warning) vs `strict` modes.

### Example Lexeme YAML Representation

```yaml
lexeme:
  language: fr
  lemma: manger
  pos: verb
  attributes:
    conjugation_group: 1
    auxiliary: avoir
  forms:
    - surface: mange
      features: { tense: present, person: 1s }
    - surface: mangé
      features: { form: past_participle }
  senses:
    - id: fr-manger-1
      concept: concept:consume-food
      gloss: "to eat (consume solid food)"
      cefr: A1
      synonyms_in_concept: [bouffer] # colloquial sense sharing concept:consume-food
      examples:
        - text: "Nous mangeons ensemble ce soir."
          translation: "We are eating together tonight."
          provenance: course:french-a1
          license: CC-BY-SA-4.0
    - id: fr-manger-2
      concept: concept:erode-resources
      gloss: "to eat up / consume (money, time)"
      cefr: B2
```

### Seed Data & External Integrations

- **Open seed corpora:** Wikidata Lexemes (`CC0`), Wiktionary extracts via `kaikki.org` (`CC BY-SA 3.0`), Tatoeba sentences (`CC BY 2.0`), Lingua Libre (`CC BY-SA 4.0`), and Mozilla Common Voice (`CC0`).
- **Context Reverso:** Reverso does not offer a public commercial/open API and prohibits automated scraping in its Terms of Service. **Qrim will not scrape Context Reverso.** Instead, Qrim builds its own community-scored example corpus from open datasets and optional AI gap-filling, leaving a clean connector interface should an official Reverso API partnership ever become available.
- **AI gap-filling:** When a word lacks examples in the DB, an AI worker can generate candidate sentences marked `status: unverified_ai` with model/prompt provenance; community votes or native-speaker review promote them to `verified`.

---

## 6. Tags → Typed Facets & Smart Tags

In `crds`, relying on an LLM to invent and manage freeform tags led to tag sprawl (`verb` vs `verbs` vs `action`), inconsistent CEFR tags, and clunky cross-filtering. Qrim replaces flat freeform tags with **typed facets**:

1. **Structured attributes (schema-validated per language):** Core linguistic properties—`pos`, `gender`, `number`, `cefr`, `frequency_band`, `register`, `variety`, `script`—are typed fields validated against a per-language YAML schema (`noun_classes`, `cases`, `tones` vary by language).
2. **Namespaced tags:**
   - `pos:*`, `cefr:*` (system-derived from attributes)
   - `topic:*` (hierarchical taxonomy, e.g., `topic:food/fruit`, `topic:travel/directions`)
   - `grammar:*` (references a theory node ID, e.g., `grammar:fr/passe-compose`)
   - `course:*` (scoped to a course)
   - `user:*` (unrestricted personal learner tags)
3. **Smart Tags (Saved Queries):** Dynamic virtual collections defined by filter expressions, e.g., `(pos:verb AND cefr:A2 AND due) NOT tag:mastered`.
4. **LLM constraint:** When AI assists with tagging, it may only **propose** tags from the language's existing allowed facet vocabulary; proposals stay pending until confirmed by rule or human.
5. **Materialized aggregates:** Following the `crds` `deck_tags` design lesson, `deck_facets` / `course_facets` summary tables are updated incrementally on write/sync so cross-filtering never scans full entry tables.

### Decided: `topic:*` Taxonomy Governance

| Option | Pros | Cons |
|---|---|---|
| **Flat global list** | Simplest UI and queries | Collisions and inconsistent granularity across languages |
| **Strict global hierarchy** | Cross-language comparability (`topic:food/fruit` works everywhere) | Western/Eurocentric bias; misses culturally specific domains in indigenous languages |
| **Hierarchical core + per-language extensions** | Balances universal starter topics with community-curated cultural extensions | Slightly more complex taxonomy UI |

**Decision:** **Hierarchical core + per-language community extensions.**

---

## 7. Cards, Spaced Repetition & Append-Only Review Log

- **Card model:** A card is the tuple `(target_item, skill_template)` where `target_item` is a `sense`, `chunk`, `grammar_point`, or `minimal_pair`, and `skill_template` is one of `receptive_recall` (L2→L1), `productive_typed` (L1→L2), `listening_dictation`, `cloze`, `speaking`, or `grammar_contrast`.
- **Separate scheduling & sibling burying:** Productive and receptive recall transfer asymmetrically (see [Research Report §2](./research/language-learning-techniques.md#2-retrieval-practice-testing-effect-desirable-difficulties-generation)), so each card has independent FSRS memory state `(D, S, R)`. Sibling cards derived from the same `sense` or `lexeme` are automatically buried until the next day when one is reviewed.
- **Scheduler engine:** **FSRS-6** (21-parameter DSR model) is the default via **`ts-fsrs`** across both the TypeScript backend and web/offline clients, paired with **`fsrs-rs` compiled to WASM** for parameter optimization. Legacy SM-2 and Leitner remain available behind a scheduler plugin interface for Anki import compatibility and user preference.
- **Append-only `review_log`:** Every review appends an immutable row capturing all data required for FSRS-6 parameter optimization, analytics, and multi-device sync:
  - `review_id` (UUIDv7), `user_id`, `card_id`, `target_item_id`, `target_revision`
  - `review_time` (UTC ms) + `day_cutoff_offset_mins` + `timezone`
  - `rating` (`1=Again, 2=Hard, 3=Good, 4=Easy`), `state_before`, `review_type` (`scheduled`, `cram`, `filtered`, `reset`)
  - `elapsed_seconds`, `scheduled_interval_days`, `d_before`, `s_before`, `d_after`, `s_after`, `scheduler_id`, `params_hash`
  - `skill_template`, `direction`, `duration_ms`, `answer_given`, `correct`, `hint_used`, `client_id`
- **Local-first offline sync & authority:** In Phase 1, the Nuxt client caches active study sessions in **IndexedDB** (behind thin Vue composables `useDecks`, `useNotes`, `useReviewSession`), schedules locally via `ts-fsrs`, and pushes `review_log` batches to `POST /v1/reviews/batch` with `review_id` idempotency keys. Because the log is append-only and rows use UUIDv7 + `user_id`, merges are conflict-free (server replays/validates as canonical authority) and upgrading to full local SQLite/OPFS sync cursors or PowerSync/ElectricSQL later remains isolated to the composable layer.
- **Parameter optimization:** Once a user reaches `≥ 1,000` scheduled reviews in a preset/deck group, a `pg-boss` background job runs `fsrs-rs` (WASM) to fit personalized FSRS-6 parameters and updates the preset hash.

---

## 8. Loadouts

To solve clunky multi-deck selection and tag toggling, learners save named **Loadouts**—one-click study configurations that can be pinned to the home screen or shared by URL:

```yaml
id: french-morning-verbs
name: "Morning French Verbs (Typed)"
sources:
  decks: [french-a1-core, my-irregulars]
  smart_tags: ["cefr:A2 AND pos:verb"]
filters:
  include_facets: ["grammar:fr/passe-compose"]
  exclude_tags: ["user:suspended"]
session:
  modes: [productive_typed, cloze]
  interleave_contrasts: true
  max_new: 10
  max_reviews: 40
  desired_retention: 0.90
```

Courses can ship **recommended loadouts** per unit (e.g., "Unit 3 Review + Unit 1–2 Interleaved"), and a built-in **"Today" auto-loadout** aggregates all due cards across active courses and personal decks.

---

## 9. Course Content Format ("Content as Code")

A Qrim course is a structured Git repository compiled into PostgreSQL tables and cached JSON/HTML artifacts for fast serving:

```text
french-everyday-a1/
├── qrim.yaml                 # Manifest: id, languages, CEFR targets, license, pricing, pinned lexicon rev
├── units/
│   ├── 01-greetings/
│   │   ├── lesson.md         # Extended markdown with embedded exercises & theory links
│   │   └── dialogue.yaml
├── theory/
│   ├── present-tense.md      # Reusable theory node referenced by multiple units
│   └── nasal-vowels.md
├── decks/
│   └── unit-01-vocab.yaml    # References lexicon sense IDs + course overrides
├── exercises/
│   └── unit-01-drills.yaml   # Structured exercises (optional separation from markdown)
├── loadouts/
│   └── unit-01.yaml
└── media/
    └── audio/
```

### Extended Markdown Dialect

Qrim extends CommonMark + GFM with **generic directives** (`remark-directive` syntax) and stable block IDs (`{#id}`) so lessons, theory nodes, audio, lexicon links, and interactive exercises stay human-readable and diffable in Git:

```markdown
# Talking About Habits {#unit-2-habits}

In French, regular **-er** verbs follow a predictable pattern in the
:theory[present tense]{ref="theory/present-tense"}.

::audio{src="media/audio/dialogue-02.opus" transcript="transcripts/d02.vtt"}

Notice how :word[manger]{sense="fr-manger-1"} keeps an **e** before **-ons**:
*nous mangeons* {#note-manger-spelling}.

:::exercise{id="ex-u2-cloze-1" type="cloze" theory="theory/present-tense" skill="productive_typed"}
prompt: "Complete with the correct form of *manger*:"
sentence: "Nous {{mangeons}} du pain chaque matin."
hints:
  - "Check the consonant before -ons to keep the soft /ʒ/ sound."
:::
```

### Markdown Parser Runtime (Settled via Unified TypeScript)

Because Qrim uses a Unified TypeScript stack, Extended Markdown parsing (`unified`/`remark` → mdast ↔ ProseMirror JSON) lives in a single shared monorepo package (**`@qrim/markdown`**). Both the backend `courses` compiler (`pg-boss` job on repo push/publish) and the frontend rich-text editor import the exact same parser and Zod directive schemas—eliminating dual-parser drift or cross-language sidecars.

### Decided (`ADR-0007`): ProseMirror-Based Web Editor

| Option | Pros | Cons |
|---|---|---|
| **Raw ProseMirror** | Maximum control, zero abstraction tax | High boilerplate for menus, Vue integration, collaborative extensions |
| **TipTap (MIT Core, Vue 3 bindings)** | Native Vue 3 `VueNodeViewRenderer`, rich ecosystem, custom node views for `:word` / `:::exercise` | Commercial Pro extensions exist (we stick strictly to MIT core); markdown round-tripping needs care |
| **Milkdown** | Markdown-first architecture built directly on ProseMirror + `remark` | Smaller Vue ecosystem and fewer ready-made UI primitives than TipTap |

**Decision:** **TipTap (MIT core)** for Vue 3 / Nuxt 4 UI polish and custom interactive node views, paired with strict `@qrim/markdown` serializers (with **Milkdown** kept as a fallback if a Phase 2 spike surfaces markdown round-tripping friction).

---

## 10. Annotations, Overlays & Personal Workspace

Learners can annotate any course, theory page, or lexicon entry without waiting on upstream maintainers:

- **Resilient anchoring:** Bookmarks, highlights, and notes anchor primarily to stable `{#block-id}` attributes and secondarily to **W3C Web Annotation selectors** (`TextQuoteSelector` storing `exact`, `prefix`, and `suffix`). When a course updates, anchors re-attach automatically even if surrounding paragraphs shift.
- **Local theory overlays:** Editing a course's theory page creates a private **user patch/overlay** against the course's commit SHA. When the course releases a new version, Qrim performs a **3-way merge** (base revision, new upstream revision, user overlay) and surfaces conflict markers only where both edited the same block.
- **Own chapters:** Learners can author standalone markdown documents inside a personal notebook and pin them directly into a course's sidebar navigation (e.g., "My notes on French liaisons" right after Unit 3).
- **"Propose upstream" bridge:** Any local edit or correction includes a one-click **"Propose upstream"** action that packages the learner's local diff into a community Change Request / Pull Request against the course repository.
- **Zettelkasten backlinks & export:** Notes link across cards, senses, theory nodes, and passages with bidirectional backlinks, and export cleanly as standard Markdown + YAML frontmatter.

---

## 11. Collaboration Model (GitHub-Style Workflows)

### Open Question: How should Git-based courses and community PRs be hosted and executed?

| Option | Pros | Cons |
|---|---|---|
| **(A) Native Node/Bun Git + custom PR UI (`isomorphic-git` / `git` CLI)** | Fully unified UX inside Qrim; custom diffing for YAML/exercises | Building a reliable PR/merge/conflict/review UI from scratch is massive scope |
| **(B) Embedded/integrated Forgejo (Gitea fork)** | Battle-tested Git, forks, PRs, webhooks, SSH/HTTPS, and future ForgeFed federation | Operational complexity of running/syncing a second service + SSO integration |
| **(C) External Git hosting (GitHub / Codeberg / GitLab) + webhooks** | Zero Git hosting maintenance for MVP; creators already have accounts | External account barrier for non-technical teachers; in-app edits need a bot/OAuth bridge |
| **(D) Database-native revisions (Wikipedia/Wikidata model)** | Instant inline editing, field-level voting, zero Git friction for non-coders | Loses local CLI/Git workflows, branching, and standard offline course repos |

**Recommendation — Hybrid Model:**
1. **Courses (structured multi-file curricula):** Use **Git**. Start in Phase 2–3 with **Option (C)** (import any public/private Git repo via URL + webhooks, plus an in-app "Suggest Edit" form that opens a PR via a Qrim bot or OAuth token). Re-evaluate **Option (B) Forgejo** once native hosting and paid private repos demand first-party Git storage.
2. **Global Lexicon (millions of small records):** Use **Option (D)**—database-native field-level revisions, suggested edits, provenance logs, and community voting—because Git pull requests do not scale gracefully to thousands of daily micro-edits on single dictionary senses.
3. **Paid courses:** Stored in private repositories or encrypted storage buckets; Qrim issues time-limited/entitlement-gated compiled bundles rather than raw Git clone access unless the creator permits source access.

---

## 12. Community Quality, Credibility & Moderation

- **Per-language scoped reputation:** Credibility is earned **separately per language** (a trusted Polish reviewer does not automatically gain moderation rights in Swahili). Points accrue from accepted lexicon edits, upheld peer corrections, and helpful example votes.
- **Trust levels (Discourse-style):**
  - *TL0 New:* Can study, keep private notes, flag errors; rate-limited suggestions.
  - *TL1 Basic:* Suggest lexicon edits, upvote/downvote examples.
  - *TL2 Contributor:* Review/verify AI-generated gap fills, submit course PRs directly.
  - *TL3 Steward:* Merge routine lexicon edits, handle flags, verify native-speaker claims.
- **Weighted voting & native badges:** Votes on example sentences and translations are weighted by per-language trust level. Native speakers can self-declare and earn peer-verified badges.
- **Course vs. community truth:** Course authors always control what appears in their course via pinned revisions and course overrides ("Verified by course author" badge), preventing community edit wars from disrupting active classes.
- **Anti-abuse:** Per-token rate limits, new-account edit queues, automated spam heuristics, and audit trails on all moderation actions.

---

## 13. Plugin & Extensibility Architecture

Creators and developers need freedom to build rich experiences (custom interactive games, language tools, themes) without opening security holes or coupling tightly to Qrim internals.

```mermaid
flowchart LR
    Host["Qrim Host App (Course / Practice Runner)"]
    Iframe["Tier 2: Sandboxed Iframe (UI / Exercise Plugin)"]
    WASM["Tier 3: Server WASM Runtime (WebAssembly / Extism)"]

    Host <-->|"postMessage JSON-RPC (versioned contract)"| Iframe
    Host -->|"Capability-gated RPC"| WASM
```

### Four Extensibility Tiers

| Tier | Mechanism | Use Cases | Security & Isolation |
|---|---|---|---|
| **1. Declarative Blocks** | JSON Schema + safe template rendering | Custom callout boxes, conjugation tables, dialogue cards | Zero executable code; trivial validation |
| **2. Client UI / Exercise Plugins** | Web Components inside **sandboxed `<iframe>`** (`sandbox="allow-scripts"`) communicating over a versioned `postMessage` bridge | Interactive matching games, drag-and-drop syntax builders, articulatory mouth toys | Strict CSP, no host DOM/cookie access, no arbitrary network calls unless granted in manifest |
| **3. Server-Side WASM Plugins** | Bun/Node host running WASM via native **WebAssembly / Extism** | Custom answer graders, tokenizers/lemmatizers, transliterators, custom SRS schedulers, deck importers | Memory/CPU time caps, deterministic sandbox, zero filesystem/network unless explicitly capability-granted |
| **4. Custom Clients** | Public OpenAPI 3.1 REST API + `@qrim/client` TS SDK | Mobile apps, `crds` TUI, desktop widgets, CLI tools | Scoped OAuth/PAT permissions |

**Dogfooding the Exercise Plugin Contract:** Built-in exercise types (e.g., cloze, typing, dictation) implement the same conceptual contract as Tier 2 plugins:
- **Host → Plugin:** `{ exercise_payload, user_locale, input_mapping_active, hints_allowed }`
- **Plugin → Host:** `{ completed, correct, suggested_rating (1..4), answer_given, duration_ms, hint_used, error_spans }`
- **Host responsibility:** Only the host writes `review_log` and updates FSRS state, preventing buggy or malicious plugins from corrupting SRS integrity.

**Marketplace & versioning:** Plugins declare semantic versions (`plugin_api: ^1.0`), requested capabilities, and source repositories. Official marketplace listings undergo automated static checks and signed manifests; unverified plugins require explicit user opt-in.

### Open Question: How much freedom should initial UI plugins have?

- **Option A (Strict):** Only exercise widgets and content blocks inside lesson/practice slots.
- **Option B (Broad):** Full custom navigation tabs, dashboard panels, and background data hooks.
- **Recommendation:** Ship **Tier 1 + Tier 2 (exercise & content-block slots only)** first to stabilize the `postMessage` contract before opening full workspace panels.

---

## 14. Input Methods & Keyboards

Carried over and generalized from `crds/internal/mapping`:

- **Longest-suffix compose engine:** Typing `e` then `/` replaces the suffix `e/` with `é` in a single rune/codepoint-indexed pass at the cursor without re-scanning earlier text. Implemented in a shared **`@qrim/input-mapping` TypeScript package** (used identically in the browser and API validation), with a compatible Go port already in `crds` for the TUI client.
- **Three-layer resolution:** Platform built-in defaults per language/script `<` Course `input_mappings` `<` User overrides.
- **UX parity:** Live trigger legend (`e/→é`) shown above the input box, one-keystroke toggle (`Ctrl+P` / UI button) to enter literal characters, plus a clickable **on-screen accent/character bar** for mobile and unfamiliar scripts (IPA, Cyrillic, Ge'ez, etc.).
- Served via API (`GET /v1/input-mappings`) so every third-party client gets identical language mappings.

---

## 15. Pronunciation & Articulatory Subsystem

Grounded in [Research Report §8](./research/language-learning-techniques.md#8-pronunciation):

1. **Phoneme inventory pages:** Per-language IPA vowel and consonant tables linked to lexicon entries and minimal-pair drills.
2. **Interactive vowel trapezoid & parametric sagittal mouth diagram:** An SVG vocal-tract cross-section driven programmatically by articulatory parameters (`tongue_height`, `tongue_backness`, `lip_rounding`, `velum_open`, `voicing`, `place`, `manner`), visualizing tongue and velum positions for any phoneme or contrast.
3. **Sound generation (layered):**
   - *Primary (highest pedagogical fidelity):* Multi-speaker human audio recordings imported from Wikimedia Lingua Libre / Common Voice and community recording drives—powering **High Variability Phonetic Training (HVPT)** minimal-pair identification (requiring ≥ 4–6 distinct speakers per contrast).
   - *Interactive vowel synthesis (secondary):* Browser WebAudio formant synthesis mapping tongue height → `F1` and backness/rounding → `F2`/`F3` for live vowel exploration, plus an optional **Pink Trombone**-style (MIT) 2D articulatory tube widget as a Tier 2 plugin.
4. **Record-and-compare & assessment plugins:** Browser audio capture with pitch-contour tracking (`YIN`/`pYIN` in WASM) and Dynamic Time Warping (DTW) overlay against native recordings (valuable for tonal languages and prosody). Optional phoneme-recognition / Goodness-of-Pronunciation (GOP) scoring (`Allosaurus`, `wav2vec2-XLSR`, Meta `MMS`) runs strictly as a plugin and is presented **only as a low-stakes visual hint** (never an authoritative pass/fail grade) due to accent and low-resource bias.

> **Research caveat:** HVPT with multi-speaker recordings has **high** empirical support; interactive articulatory synthesis toys are useful for conceptual awareness but have **low/untested** direct learning-outcome evidence and should be scoped accordingly.

---

## 16. AI Architecture & Cost Control

Qrim uses an **AI Gateway** module (`apps/api/src/modules/ai`) generalizing `crds`'s multi-provider setup (`ollama`, `openai`, `gemini`, `openrouter`, `groq`, `pollinations`) into a unified interface.

### Open Question: How should AI inference be funded and routed?

| Option | Pros | Cons |
|---|---|---|
| **BYOK (Bring Your Own Key)** (encrypted or client-forwarded) | Zero inference cost for Qrim; user chooses model/privacy | Setup friction for non-technical learners |
| **MCP Server** (Qrim exposes tools/resources to user's Claude/Gemini/IDE) | Zero cost; leverages subscriptions users already pay for; native agent chat | Requires external MCP-compatible client |
| **Self-hosted open-weights** (Ollama / vLLM with Gemma, Qwen, Llama) | Full privacy and predictable hardware cost for self-hosters | GPU hosting costs if offered at scale on Qrim Cloud |
| **Platform-hosted proprietary APIs** | Seamless out-of-the-box UX | Unbounded variable cost; requires strict quotas or paid tier |

**Recommendation:** Launch with **MCP Server + BYOK + Ollama (for self-hosters)** so core platform economics never depend on subsidizing tokens. Add a modest **hosted AI quota** only alongside a paid SaaS convenience tier.

### Guardrails, Cost Amortization & Capabilities

- **Cache in the shared lexicon:** AI-generated example sentences or glosses are stored once in the community lexicon (with `provenance: {model, prompt_version, timestamp}` and `status: unverified_ai`), amortizing generation across all learners.
- **Low-resource safety rule:** Auto-generation and unreviewed AI suggestions are **disabled by default for Tier 0–2 low-resource languages** and never auto-published to canonical courses due to high hallucination and cross-lingual contamination rates.
- **Agent tool surface (via Chat UI & MCP):**
  - Hybrid semantic + lexical search over courses, theory nodes, and lexicon (`pgvector` + `pg_trgm`).
  - Interactive exercise generation **strictly validated against the exercise JSON schema** before rendering.
  - Draft deck and loadout creation from user prompts or reading passages.

---

## 17. API Design

- **OpenAPI 3.1 contract-first REST + SSE:** Routes and schemas are defined in `@hono/zod-openapi` (`apps/api` + `@qrim/shared`), automatically emitting `/openapi.json`, serving interactive API documentation via **Scalar** (`@scalar/hono-api-reference`) at `/docs`, and enforcing backward compatibility via **`oasdiff`** in CI. AI chat responses stream over standard **Server-Sent Events (SSE)**.
- **Published SDKs:** Generated TypeScript client (`@qrim/client` via `openapi-typescript` or `@hey-api/openapi-ts`) published for web, plugin, and third-party developers, alongside standard `openapi.json` codegen for Go (`oapi-codegen` for `crds`), Swift, Kotlin, and Python.
- **API conventions:**
  - Native HTTP semantics: `GET` endpoints carry `ETag` and `Cache-Control` headers for CDN caching of courses, lexicon entries, and input mappings.
  - Keyset/cursor pagination on all list endpoints (`?cursor=...&limit=...`).
  - `PATCH` with JSON Merge Patch for partial updates.
  - `Idempotency-Key` headers (and `review_id` deduplication) on mutations and offline review batch uploads.
  - Per-token and per-IP rate limiting.
  - **Capability discovery endpoint** (`GET /v1/capabilities`) returning enabled modules, supported AI modes, plugin API version, and max limits so custom clients adapt gracefully to self-hosted instances.

---

## 18. Identity, Users & Bot Accounts

### Decided (`ADR-0009`): Authentication & IAM Strategy

| Option | Pros | Cons |
|---|---|---|
| **Better Auth (TypeScript library)** | Zero extra containers; native Drizzle/Postgres adapter; built-in sessions, OAuth, API keys, and passkeys | Coupled to TS backend (acceptable in Unified TS stack); OIDC provider features need explicit wiring if added later |
| **Custom minimal `identity` module** | Total control over every table and token flow | Unnecessary security boilerplate for sessions, OAuth, and CSRF |
| **Zitadel / Ory Kratos / Keycloak** | Battle-tested standalone OIDC server, MFA out of the box | Heavy operational footprint (especially Keycloak/JVM) for hobby self-hosters |

**Decision:** Adopt **Better Auth** inside the `identity` module (backed by Drizzle + PostgreSQL) for web sessions, OAuth login (GitHub/Google), and scoped Personal Access Tokens for CLI/`crds`/MCP, avoiding extra auth containers while preserving a clean boundary if standalone OIDC is ever needed.

- **First-class Bot Accounts:** Inspired by GitHub Apps—each bot has an owning user/maintainer, strictly scoped tokens, higher/separate API rate limits, and mandatory `bot` provenance badges on every generated example or PR.
- **Privacy & compliance:** Full self-service account data export (GDPR-aligned), hard deletion/anonymization of personal data while preserving CC-licensed community contributions under attribution rules, and age-gating / guardian controls before any social chat or tandem features launch.

---

## 19. Data & Scalability Path

PostgreSQL is the single source of truth, using time-sortable **UUIDv7** primary keys across distributed/offline-created entities (`review_id`, `note_id`, `card_id`).

- **Sizing projection:** At 100k daily active learners completing 100 reviews/day, `review_log` grows by ~10M rows/day (~3.6B rows/year).
- **Evolution without rewrites:**
  1. **Single node (MVP → 10k+ users):** One Postgres instance + S3/MinIO + in-process LRU cache + `pg-boss` workers in the TypeScript API server (no Redis required).
  2. **Partitioning & replicas:** Range-partition `review_log` by month (`review_time`), archive cold partitions to Parquet on S3, and route read-heavy course/lexicon queries to Postgres read replicas.
  3. **Dedicated search:** When `pg_trgm` + `pgvector` latency climbs under corpus growth, sync lexicon and course indexes via outbox jobs to Meilisearch or Typesense.
  4. **Selective extraction:** Only CPU/GPU-heavy or spiky workloads (`ai` inference workers, media transcoding, course compiler) split into separate worker deployments—sharing the same DB/queue contracts.
- **Media delivery:** Compiled course JSON, audio clips, and images sit behind an HTTP CDN (`Cache-Control: immutable` on content-addressed hashes).

---

## 20. Deployment & Self-Hosting

Self-hosters deploy via a single `docker-compose.yml`:

- `qrim-api`: **Bun** TypeScript server running HTTP/OpenAPI 3.1 + SSE + `pg-boss` background workers + automated Drizzle migrations on startup (optionally compiled to a standalone Bun binary).
- `postgres`: PostgreSQL 17 with `pgvector` and `pg_trgm`.
- `minio` (or external S3/R2): Audio, image, and compiled bundle storage.
- `qrim-web`: Thin **Nuxt 4** container (optional if using API-only with `crds` or custom clients).
- *(Optional, post-MVP)* `valkey`: Distributed cache for multi-instance deployments.

---

## 21. Federation (Future Open Question)

Could independent Qrim communities (e.g., an indigenous language archive running its own self-hosted server for CARE sovereignty) share courses or allow roaming learners without centralizing data?

- **Options:** Centralized hub with external Git mirrors vs. **ActivityPub / ForgeFed** federation for cross-instance course discovery, change requests, and verified badge portability.
- **Recommendation:** **Defer until post-v1**, while keeping all entity identifiers globally unique (UUIDv7 + origin domain/URI fields in metadata) so federation does not require schema rewrites later.

---

## 22. Repository State (Clean Monorepo Reset)

The initial repository contained an incomplete Go + ConnectRPC + Buf + `sqlc` + Goose skeleton (`cmd/`, `internal/`, `gen/`, `proto/`, `sql/`, `go.mod`). Per **`ADR-0000`**, that skeleton has been removed so Phase 0 starts cleanly as a Unified TypeScript monorepo (`apps/api`, `apps/web`, `packages/*`) without carrying unused Protobuf or Go scaffolding.

---

## 23. ADR Backlog

Significant architectural decisions will be recorded in `docs/adr/NNNN-<slug>.md` as they are finalized:

| ID | Title | Status |
|---|---|---|
| ADR-0000 | Core tech stack selection (Unified TypeScript: Bun + Hono + OpenAPI 3.1 + PostgreSQL + Thin Nuxt 4, drop MVP Redis) | **Decided** ([See Stack Review](#decided-stack--architectural-review)) |
| ADR-0001 | Code, SDK, and default content licensing (**AGPL-3.0** server/web, **MIT** SDKs/API, **CC BY-SA 4.0** content) | **Decided** ([Vision §9](./vision.md#9-licensing)) |
| ADR-0002 | OpenAPI 3.1 contract (`@hono/zod-openapi`), `oasdiff` CI & `@qrim/client` SDK pipeline | Proposed (§17) |
| ADR-0003 | PostgreSQL (**Drizzle**) + `pg-boss` transactional outbox pattern | **Decided** (§3) |
| ADR-0004 | FSRS-6 (`ts-fsrs` / `fsrs-rs` WASM) default scheduler & append-only `review_log` contract | **Decided** (§7) |
| ADR-0005 | Lexeme–Form–Sense–Concept model & variant expansion | Proposed (§5) |
| ADR-0006 | Extended Markdown dialect in shared `@qrim/markdown` package | **Decided** (§9) |
| ADR-0007 | Web editor choice (**TipTap MIT core**, Milkdown fallback) | **Decided** (§9) |
| ADR-0008 | Course Git backend (external webhooks vs embedded Forgejo) | Proposed (§11) |
| ADR-0009 | Identity strategy (**Better Auth**) & first-class bot accounts | **Decided** (§18) |
| ADR-0010 | Sandboxed iframe exercise plugin `postMessage` v1 contract | Proposed (§13) |
| ADR-0011 | AI gateway policy (MCP/BYOK default, low-resource provenance) | Proposed (§16) |
| ADR-0012 | Frontend UI library & styling (**Nuxt UI v4** + Tailwind CSS v4, Reka UI for bespoke primitives) | **Decided** ([ADR-0012](./adr/0012-frontend-ui-library.md)) |
| ADR-0013 | Touch-first responsive layouts with desktop keyboard shortcuts layered on top | **Decided** ([ADR-0013](./adr/0013-touch-first-keyboard-layered-ux.md)) |
| ADR-0014 | Non-modal `TheorySplitPane` & side-by-side personal notes (inline 3-way overlays parked in `IDEA-002`) | **Decided** ([ADR-0014](./adr/0014-side-by-side-notes-and-theory-split-pane.md)) |
