# Qrim Execution & Validation Plan

> Phased roadmap combining early market validation with incremental engineering delivery—starting from a working single-player tool before expanding into courses, community collaboration, plugins, and a marketplace.

Related documents: [Product Vision](./vision.md) · [System Architecture](./architecture.md) · [Feature Catalog](./features.md) · [Project Status](./status.md) · [Evidence-Based Research](./research/language-learning-techniques.md)

> **Hybrid Roadmap & Agent Queue (see [`AGENTS.md`](../AGENTS.md#hybrid-roadmap--automated-agent-workflow-scriptspmts)):**
> This document tracks **Phases (`P0`–`P7`), validation hypotheses, and Epics**. Atomic, single-PR engineering slices live in **[GitHub Issues](https://github.com/levkz/qrim/issues) + GitHub Projects v2 (`Qrim Agent Roadmap`)** (`bun run pm:list`) using strict tier routing:
> `tier:difficult` (`[difficult]` → Antigravity `pro`) · `tier:standard` (untagged → Antigravity default) · `tier:minor` (`[minor]` → OpenCode / `flash`) · `tier:human` (`[human]` → manual discovery/ops, skipped by bots).

---

## 1. Strategic Approach

1. **Validate before building the whole platform.** The two-sided creator/learner marketplace and full GitHub-style collaboration stack are expensive to build; validate demand and creator willingness first with interviews, a waitlist, and one concierge course.
2. **Deliver single-player value on day one ("come for the tool, stay for the network").** Phase 1 replaces `crds` as a genuinely superior daily study workspace (FSRS-6, synonym-aware typing, loadouts, compose mappings) even with zero other users.
3. **Build in vertical slices.** Every phase ends with a usable release and concrete exit criteria rather than unintegrated backend scaffolding.
4. **Ruthless scope discipline.** The complete vision spans multiple years for a small team or solo maintainer; defer high-complexity domains (marketplace payments, WASM plugins, audio DSP/HVPT, federation) until earlier hypotheses pass.

```mermaid
flowchart LR
    P0["Phase 0: Validation & Foundations"] --> P1["Phase 1: Single-Player MVP"]
    P1 --> P2["Phase 2: Courses & Personal Workspace"]
    P2 --> P3["Phase 3: Community & Connectors"]
    P3 --> P4["Phase 4: AI Assistant & MCP"]
    P3 --> P5["Phase 5: Plugin Runtime"]
    P4 --> P6["Phase 6: Marketplace"]
    P5 --> P6
    P6 --> P7["Phase 7: Pronunciation Lab & Input Library"]
```

---

## 2. Phase 0: Validation & Foundations (~4–6 Weeks)

Run customer discovery **in parallel** with fixing the repository skeleton so code and validation inform each other before committing to Phase 1 schema details.

### Validation Experiments

1. **Learner problem interviews (15–20 interviews, starting with French & expanding to less-taught languages):**
   - *Where to recruit:* Start with French learners/communities (`r/French`, Discord servers, `crds` personal dogfooding) to benchmark against Babbel/Duolingo where the author can judge quality directly, then expand to `r/languagelearning`, niche language subreddits/Discords (e.g., Irish, Welsh, Georgian, Quechua, Esperanto), former Duolingo volunteer communities, and Anki power-user forums.
   - *Interview outline (past behavior, not hypotheticals):*
     1. Tell me about the last time you studied your target language—what apps, books, or decks did you open?
     2. Where did you write down rules, exceptions, or personal notes? Show me if comfortable.
     3. When you forgot a word or got confused during an exercise, what did you have to do to look up the "why"?
     4. What broke or frustrated you most in Duolingo / Babbel / Anki / Memrise?
     5. Have you ever tried fixing an error in a shared deck or course—what happened?
2. **Creator & teacher interviews (5–10 interviews):**
   - *Where to recruit:* Independent italki/Preply tutors, community Discord course maintainers, university/heritage-school instructors, Anki deck authors.
   - *Focus:* Current authoring workflow (Google Docs, Notion, Anki, PDFs), pain around maintaining/updating materials, comfort with Markdown/YAML vs. visual editors, and expectations around free vs. paid pricing.
3. **Landing page + waitlist with language selector:**
   - Measure signups segmented by target language tier (Tier 1 vs. less-taught languages) and role (learner vs. creator vs. native reviewer).
4. **Fake-door test for monetization:**
   - Include a non-binding interest check on the landing page / creator form ("Would you pay \$X/month for hosted sync + AI tools?" and "Would you list a paid course at a 10% platform fee?").
5. **Concierge MVP (1 pilot course — French):**
   - Author/co-author **one complete French Unit / mini-A1 module** (migrating `crds` French decks + grammar notes, optionally partnering with a French teacher/tutor from interviews) in Qrim's proposed Markdown + YAML format—testing authoring ergonomics and learner value firsthand before bringing in wider communities.

### Hypothesis Kill / Pivot Criteria

Testing hypotheses [H1–H5 from Vision §7](./vision.md#7-core-hypotheses-to-validate):

| Hypothesis | Pass Criteria | Kill / Pivot Trigger |
|---|---|---|
| **H1 (Learner pull)** | ≥40% of interviewed learners describe missing structure + notes + poor SRS integration unprompted; ≥100 waitlist signups skewed >30% toward non-tier-1 languages. | Learners are mostly satisfied with Anki + YouTube/ChatGPT and show weak interest in integrated theory/notes. |
| **H2 (Creator supply)** | ≥3 creators commit to piloting a module, and the concierge creator completes unit authoring without abandoning Markdown/YAML. | Zero creators commit without upfront payment, or Markdown/YAML proves too technical (pivot toward visual-first authoring). |
| **H3 (Community review)** | ≥5 native speakers express willingness to review small batches of examples/corrections in a specific language. | Native contributors demand heavy compensation even for small reviews (pivot away from crowd-lexicon toward creator-curated courses). |
| **H4 (Single-player hook)** | Evaluated at end of Phase 1 via daily usage retention. | Evaluated in Phase 1. |
| **H5 (Sustainability)** | ≥15% positive signal on hosted/marketplace fake-door OR clear alignment with NLnet / Prototype Fund / language-preservation grant calls. | No willingness to pay and no grant fit (scope Qrim strictly as a lightweight self-hosted OSS tool). |

### Engineering Foundations (`Phase 0`)

Bootstrap the **Bun + Drizzle + Hono + Nuxt 4** monorepo ([Architecture §Decided Stack](./architecture.md#decided-stack--architectural-review) & [§22](./architecture.md#22-repository-state-clean-monorepo-reset)) and establish developer hygiene:

- [x] Finalize Phase 0 core stack & licensing decisions: **Bun**, **Drizzle**, **Better Auth**, **Thin Nuxt 4**, **IndexedDB** offline queue, **TipTap**, **AGPL-3.0 / MIT / CC BY-SA 4.0**.
- [x] Scaffold Bun workspaces (`apps/api`, `apps/web`, `packages/shared`, `packages/markdown`, `packages/input-mapping`, `packages/client`) with shared `tsconfig` and Biome config.
- [x] Stand up **Hono + `@hono/zod-openapi`** skeleton serving `/openapi.json` and generated `@qrim/client` SDK (`ADR-0002`).
- [x] Add `docker-compose.yml` (PostgreSQL 17 + `pgvector`, MinIO; no Redis in MVP) and `.env.example`.
- [x] Set up GitHub Actions CI (`typecheck`, `lint`, `bun run test`, and `oasdiff` OpenAPI breaking-change check on PRs).
- [x] Add `LICENSE` (AGPL-3.0 + MIT SDKs + CC BY-SA 4.0 notice per `ADR-0001`), `packages/client/LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `docs/adr/0000-template.md`.
- [x] Generate initial Drizzle SQL migration (`apps/api/src/db/migrations/0000_violet_the_hunter.sql`) and smoke-test live Bun API endpoints *(run `docker compose up -d && bun run db:migrate` once Docker Desktop starts)*.

---

## 3. Phase 1: Single-Player MVP

**Goal:** Deliver a rock-solid personal vocabulary and SRS workspace that replaces `crds` for daily study and validates **H4**.

- **Backend:**
  - [x] `identity` + `users` (**Better Auth** with Drizzle/PostgreSQL: email/password + session auth, user timezone/day-cutoff, `user_profiles`, `outbox_events`). *(OAuth & scoped PATs pending.)*
  - [x] `lexicon`-lite (`language` with variety/script + NFC normalization, `lexeme`, `form`, `sense`, `concept`, `example`, `pronunciation`).
  - [x] `decks` + typed `facets` (`pos`, `cefr`, `topic:*` hierarchical core + per-language extensions, `grammar:*`, `user:*`), smart tags (boolean query parser & AST), and materialized `deck_facets` aggregates.
  - [x] [difficult] `srs`: FSRS-6 (`ts-fsrs` + `fsrs-rs` WASM) scheduler, direction-separated cards, sibling burying, append-only `review_log`, Drizzle migration, and idempotent `POST /v1/reviews/batch` ([Architecture §7](./architecture.md#7-cards-spaced-repetition--append-only-review-log)).
  - [x] `loadouts`: one-click training presets + built-in "Today" auto-loadout (`/v1/loadouts*` endpoints, Drizzle migration, and `@qrim/client` regen).
  - [x] `input`: layered compose mappings (`e/` → `é`) via `@qrim/input-mapping`, served over OpenAPI 3.1 REST (`GET /v1/input-mappings`).
  - [x] Importers/Exporters: `crds` deck YAML importer (`POST /v1/decks/import/crds`, preserving variant expansion syntax `mang[er/ez]` and `petit(e)`).
  - [x] `identity` follow-up: OAuth provider wiring and scoped Personal Access Tokens (PATs) extending Better Auth.
  - [ ] Deck-to-SRS auto-enrollment (`enrollSrs` default `true` on card create/import + bulk `POST /v1/decks/{id}/enroll`) and hydrated card content + FSRS-6 interval previews in `GET /v1/loadouts/{id}/due`.
  - [ ] [minor] `decks` / `exporters` follow-up: CSV deck import (`POST /v1/decks/import/csv`), per-deck `JSON`/`Markdown`/`CSV` export, `review_log` `CSV`/`JSONL` export, and full-account `GET /v1/me/export` *(Anki `.apkg` deferred post-Phase 1)*.
- **Frontend & SDK:**
  - [x] Scaffold `apps/web` (Thin **Nuxt 4** hybrid SSR/SPA, TypeScript, `@qrim/client` generated OpenAPI TS client, `/login` and `/app/settings`).
  - [ ] Web UI & test foundation (`ADR-0012`): **Nuxt UI v4 (`@nuxt/ui`)** + **Tailwind CSS v4** (`@tailwindcss/vite`), `<UApp>` workspace layout, and **Vitest + `fake-indexeddb`** composable test harness.
  - [ ] [difficult] Web offline review queue: IndexedDB `active_cards` + `pending_reviews` queue, local `ts-fsrs` grading with **intra-session `< 1 day` learning-step re-queuing**, and idempotent `POST /v1/reviews/batch` sync flusher behind TanStack Query (`queryKeys`).
  - [ ] Web study workspace (`/app`, `/app/loadouts`, `/app/study/[loadoutId]`): Today launcher, Loadouts CRUD manager, and keyboard-first 4-grade flashcard session UI (`Space` flip, `1-4` / `a/h/g/e` grade).
  - [ ] [difficult] Web typing quiz (`/app/study/[loadoutId]`): shared synonym + Levenshtein + `strict`/`approximate` accent-mode grading (`@qrim/shared`) with `@qrim/input-mapping` live compose legend and `Ctrl+P` toggle.
  - [ ] [minor] Web decks manager & stats (`/app/decks`, `/app/decks/[id]`, `/app/stats`): `crds` YAML & CSV import/export UI, card CRUD, multi-facet + Smart Tag filter bar, SRS retention/queue stats, and one-click portability exports.
  - [ ] [human] *Stretch goal (external `crds` repo):* Minimal `crds` API-client mode syncing reviews to Qrim via the OpenAPI 3.1 REST API (`oapi-codegen`) to prove strict API/client separation early.

**Phase 1 Exit Criteria:**
- Author completely replaces `crds` with Qrim for daily language reviews.
- 20–50 early beta users complete scheduled FSRS reviews over ≥4 consecutive weeks with zero data loss in `review_log`.

---

## 4. Phase 2: Courses & Personal Workspace

**Goal:** Ship the core differentiator—Babbel-grade structured courses seamlessly bridged with personal note-taking, local edits, and bidirectional theory navigation.

- **Course Engine:**
  - [ ] [difficult] `qrim.yaml` manifest, Extended Markdown dialect (`remark-directive` + `{#block-id}`), lossless `mdast <-> ProseMirror` serializer in `@qrim/markdown`, and `POST /v1/courses/bundles` JSON bundle compiler storing compiled AST/graph in PostgreSQL `jsonb` (binary media in S3).
  - [ ] CEFR can-do course tree tracking *covered* (lesson walkthrough + inline exercises attempted) vs. *demonstrated* (`>= 80%` linked SRS items reaching FSRS `review` state with `stability >= 3d` or next-day recall `>= Good`) competence.
  - [ ] Bidirectional **Theory ↔ Exercise** linking (`Why?` drawer/split-pane inside quizzes via `Ctrl+/`; `Practice this` launcher from theory pages).
  - [ ] Cloze exercises, scaffolding ladder (MC → word bank → typed), prompt-first corrective feedback, and on-screen accent/script bar.
- **Personal Workspace:**
  - [ ] [difficult] **TipTap (MIT core)** ProseMirror editor (`ADR-0007`) with `VueNodeViewRenderer` custom directive views (`:word`, `:theory`, `::audio`, `:::exercise`) round-tripping through `@qrim/markdown`.
  - [ ] [difficult] Anchored bookmarks, highlights, and bidirectional backlinked notes (`{#block-id}` primary + W3C Web Annotation `TextQuoteSelector` fallback).
  - [ ] [difficult] **Local theory overlays** with block-level 3-way merge keyed by `{#block-id}` on upstream course updates + **own chapters** pinned into course outlines.
- **Content Milestone:**
  - [ ] [human] Publish the pilot A1 course(s) co-created with Phase 0 partner creators. *(Optional showcase: embed a lightweight static IPA/vowel-chart widget for the pilot language.)*

**Phase 2 Exit Criteria:**
- At least 1–2 complete A1 pilot courses published and actively studied by ≥50 learners using notes, overlays, and bidirectional theory navigation.

---

## 5. Phase 3: Community & Open Corpora

**Goal:** Unlock GitHub-style open-source collaboration, quality scoring, and low-resource corpus bootstrapping.

- [ ] [difficult] **Git Collaboration:** Import public Git course repositories via URL + webhooks; in-app "Suggest Edit" and "Propose Upstream" flows opening real PRs/Change Requests with line diffs; discussions per lesson/unit.
- [ ] [difficult] **Lexicon Collaboration:** Database-native suggested edits, up/down voting on translations & examples, per-language scoped reputation, Discourse-style trust levels (`TL0–TL3`), native-speaker verification, and moderation queues.
- [ ] [minor] **First-Class Bot Accounts:** Scoped tokens, owner attribution, and rate limits.
- [ ] [difficult] **Open Corpus Connectors:** Attribution-preserving importers for Wikidata Lexemes, Wiktionary (`kaikki.org`), Tatoeba, Lingua Libre, and Mozilla Common Voice.
- [ ] [difficult] **Advanced Practice & Motivation:** Interleaved contrast sets, retention dashboard, FSRS-6 per-user parameter optimizer (`≥ 1,000` reviews), easy days, error journal, weekly competence goals, gentle grace-day streaks, peer-correction feed, and CARE access-controlled community spaces.

**Phase 3 Exit Criteria:**
- External community contributors submit and merge ≥20 accepted course PRs or ≥200 reviewed lexicon edits per month without founder intervention.

---

## 6. Phase 4: AI Assistant & MCP

**Goal:** Add high-leverage AI assistance with strict provenance and zero runaway token subsidies.

- [ ] [difficult] **MCP Server first:** Expose Qrim's lexicon, decks, courses, and loadouts via Model Context Protocol so learners use existing Claude/Gemini/IDE agents at zero platform inference cost.
- [ ] [difficult] **AI Gateway (BYOK + Ollama):** Encrypted/session-forwarded user API keys and local Ollama endpoints supporting in-app chat to search theory/lexicon (`pgvector` + `pg_trgm` RAG), assemble loadouts, and generate schema-validated interactive exercises.
- [ ] **Lexicon Gap-Filling:** On-demand AI example generation cached in the lexicon with `unverified_ai` badges routed to community review—**disabled by default for Tier 0–2 low-resource languages**.

---

## 7. Phase 5: Plugin Runtime

**Goal:** Empower creators to build custom interactive exercises and language-specific tooling safely.

- [ ] **Tier 1 Declarative Blocks:** Schema-validated JSON content blocks inside lessons.
- [ ] [difficult] **Tier 2 Sandboxed UI / Exercise Plugins:** Web Components in sandboxed `<iframe>`s communicating via versioned `postMessage` JSON-RPC (`ExercisePlugin` v1). Dogfood the contract by migrating at least one built-in exercise type onto it.
- [ ] [difficult] **Tier 3 Server WASM Plugins (WebAssembly / Extism):** Capability-gated tokenizers, lemmatizers, transliterators, custom answer graders, and alternative SRS schedulers (SM-2/Leitner).

---

## 8. Phase 6: Marketplace

**Goal:** Enable sustainable creator income and platform hosting revenue once content and community loops are healthy.

- [ ] Free, pay-what-you-want, and paid course/plugin listings with free unit previews and verified learner reviews.
- [ ] Private course repository / bundle entitlement gating.
- [ ] [difficult] Payment integration (Merchant of Record or Stripe Connect, per open decision), automated creator payouts, and optional Qrim Cloud hosted sync/AI tier.

---

## 9. Phase 7: Pronunciation Lab & Extensive Input Library

**Goal:** Complete the all-in-one acquisition loop for intermediate learners and phonetic mastery.

- [ ] [difficult] **Pronunciation Lab:** Full per-language phoneme inventory pages, interactive vowel trapezoid + parametric sagittal mouth SVG, WebAudio formant vowel synthesis, **HVPT minimal-pair trainer** powered by multi-speaker community audio (`≥4–6` talkers), record-and-compare pitch/DTW overlays, shadowing mode, and optional ASR/GOP confidence-hint plugins.
- [ ] [difficult] **Input Library:** Graded reader and listening player with known-word vocabulary tracking, `95% / 98%` coverage badges, sentence looping, pitch-preserving speed control, dictation diffs, and `i+1` sentence mining.

---

## 10. Concrete First 2–4 Weeks Checklist

Actionable sprint tasks to launch **Phase 0**:

- [x] **Week 1 (Repo & Local Dev):**
  - [x] Initialize **Bun** TypeScript monorepo (`apps/api`, `apps/web`, `packages/*`) with **Drizzle** (`ADR-0003`; wire **Better Auth** `ADR-0009` next).
  - [x] Stand up Hono + `@hono/zod-openapi` server with `/v1/capabilities` and `/openapi.json` generation.
  - [x] Add `docker-compose.yml` (Postgres 17 + `pgvector`, MinIO), generate initial Drizzle SQL migration, and smoke-test live API boot *(run `docker compose up -d && bun run db:migrate` when Docker is running)*.
- **Week 1–2 (Contracts, CI & Docs):**
  - [x] Add `LICENSE` & `packages/client/LICENSE` (**AGPL-3.0 / MIT / CC BY-SA 4.0**), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `@qrim/client` OpenAPI codegen (`ADR-0002`).
  - [x] Configure GitHub Actions workflow running `typecheck`, `lint`, tests, and `oasdiff` breaking-change checks.
  - [ ] [human] Publish landing page + waitlist (language selector + fake-door pricing questions).
- **Week 2–4 (Discovery & Design):**
  - [ ] [human] Conduct first 10 learner problem interviews and 5 creator interviews using the Phase 0 script.
  - [x] Draft Phase 1 Slice 1–2 database migrations (`users`, `lexicon`, `decks`, `input_mappings` — shipped in `0000`–`0002`; remaining `srs` & `loadouts` migrations are tracked in [§3 Phase 1](#3-phase-1-single-player-mvp)).
  - [ ] [human] Sign up 1 pilot creator for the concierge A1 Markdown + YAML course test.

---

## 11. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Two-sided cold start** (no learners without courses, no creators without learners) | High | High | Lead with single-player tool (`crds` users, Anki importers) + 1–3 concierge/open-seeded courses before expecting network effects. |
| **Scope creep / solo-maintainer burnout** | High | High | Strictly enforce Phase 1–7 boundaries; keep modular monolith; reuse `ts-fsrs`/`fsrs-rs` WASM, TipTap, and external Git hosting early. |
| **Low-quality or vandalized community content** | Medium | High | Per-language scoped reputation, course revision pinning, `unverified_ai` badges, and rate-limited edit queues for new accounts. |
| **Runaway AI inference costs** | Medium | Medium | Default to MCP Server + BYOK + local Ollama; cache generated lexicon examples globally; gate hosted AI behind paid SaaS tier. |
| **Open-content license conflicts** (mixing `CC BY-SA`, `CC BY`, `CC0`, proprietary) | Medium | High | Store explicit `license` + `provenance` on every lexicon/media asset; enforce compatibility checks during course bundling/export. |
| **Moderation & safety burden** (spam, harassment, minors in social spaces) | Medium | High | Defer tandem/open chat post-v1; require trust-level gating; provide clear abuse reporting and audit logs. |
| **Payment & international tax (VAT/GST) compliance** | Medium | Medium | Defer marketplace to Phase 6; prefer a Merchant of Record (Lemon Squeezy / Paddle) over raw Stripe if solo-operated. |
| **Loss of trust with minority/indigenous communities** | Low–Med | High | Engage communities early; support private/community-only CARE access controls; never auto-publish unvetted AI output. |

---

## 12. Open Decisions Tracker

> **Settled (`ADR-0000`–`ADR-0009`):** **Bun**, **Drizzle**, **Hono + Zod OpenAPI 3.1 REST + SSE**, **PostgreSQL 17 + `pg-boss`** (no Redis in MVP), **Better Auth**, **Thin Nuxt 4** (hybrid SSR/SPA), **IndexedDB offline review queue** behind Vue composables, **TipTap (MIT core)**, **shared `@qrim/markdown`**, **Hierarchical + per-language topic taxonomy**, **AGPL-3.0 / MIT / CC BY-SA 4.0** licensing, and **French** as the initial validation target.

Remaining decisions deferred to **Phases 3–6+**:

| Decision | Options & Trade-offs | Current Lean | Reference |
|---|---|---|---|
| **Sustainability / funding** | Grants/donations + SaaS + marketplace share vs VC | Grants + donations → SaaS → marketplace | [Vision §8](./vision.md#8-sustainability--funding-options) |
| **Course Git backend** | External Git + webhooks vs Embedded Forgejo vs native `isomorphic-git` | External Git + webhooks first; evaluate Forgejo later | [Architecture §11](./architecture.md#11-collaboration-model-github-style-workflows) |
| **AI inference routing** | MCP + BYOK + Ollama vs hosted proprietary API | MCP + BYOK + Ollama first | [Architecture §16](./architecture.md#16-ai-architecture--cost-control) |
| **Initial UI plugin freedom** | Exercise/block slots only vs full workspace panels | Exercise & content-block slots first | [Architecture §13](./architecture.md#open-question-how-much-freedom-should-initial-ui-plugins-have) |
| **Marketplace payouts & share** | Merchant of Record vs Stripe Connect; 10% vs tiered fee | MoR + ~10% platform fee | [Features §12](./features.md#open-question-payment-processor--revenue-share) |
| **Federation** | Single central hub vs ActivityPub / ForgeFed | Defer post-v1; keep IDs/URIs federation-ready | [Architecture §21](./architecture.md#21-federation-future-open-question) |
