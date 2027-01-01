# Qrim Project Status

> Living handoff tracker: current implementation state, passing checks, and active GitHub Issues / Projects v2 queue. Update this file whenever a slice lands.

- **Branch / Release Model:** Trunk-based continuous release on `main` via CI-gated squash PRs (see [CONTRIBUTING.md](../CONTRIBUTING.md#6-branching--release-workflow))
- **Latest Tag:** `v0.1.0-alpha.1`
- **Repository:** https://github.com/levkz/qrim
- **Active Task Queue:** [GitHub Issues](https://github.com/levkz/qrim/issues) · `bun run pm:list`

---

## Completed

- **Phase 0 (Foundations):**
  - Bun TypeScript monorepo (`apps/api`, `apps/web`, `packages/{shared,input-mapping,markdown,client}`, `scripts/`), strict `tsconfig.base.json` (zero raw JS), Biome lint/format, `docker-compose.yml` (`pgvector/pgvector:pg17` + `rustfs/rustfs:latest`), GitHub Actions CI (`openapi:generate`, `db:migrate`, `typecheck`, `lint`, `test` against `pgvector:pg17`, `oasdiff`).
  - Licensing (`ADR-0001`): `AGPL-3.0-or-later` (`apps/*`), `MIT` (`packages/*`), `CC BY-SA 4.0` (default community content), plus `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `docs/adr/0000-template.md`, and `ADR-0012` (Nuxt UI v4 + Tailwind CSS v4).
  - Automated multi-agent PM & verification harness (`scripts/pm.ts`, `scripts/verify.ts`, `.github/ISSUE_TEMPLATE/agent-task.yml`) supporting isolated `.worktrees/issue-<N>` execution, dependency DAG checking (`Blocked by: #N`), GitHub Projects v2 sync, and CI-gated squash auto-merge.
- **Phase 1, Slice 1 (`identity` + `users`):**
  - Better Auth `identity` module (`users`, `sessions`, `accounts`, `verifications`) and `users` module (`user_profiles`, `GET /v1/me`, `PATCH /v1/me/profile`, `user.profile_updated` transactional `outbox_events`), Drizzle migrations `0000` & `0001`.
  - OpenAPI 3.1 emission (`apps/api/openapi.json`), interactive Scalar API reference (`GET /docs` via `@scalar/hono-api-reference`), and generated `@qrim/client` SDK.
  - Thin Nuxt 4 `useSession()` and `useProfile()` composables, `/login`, and `/app/settings` pages.
- **Phase 1, Slice 2 (`lexicon`-lite + `decks`/facets + `input` + `crds` importer):**
  - `input` module: `GET /v1/input-mappings` layered resolution backed by `@qrim/input-mapping` with `ETag` / `304` and `Cache-Control`.
  - `lexicon`-lite module: `languages` (with `variety` + `script` + NFC normalization), `concepts`, `lexemes`, `forms`, `senses`, `examples`, `example_senses`, and `pronunciations`, plus `/v1/lexicon/*` routes and `lexicon.lexeme_created` outbox events.
  - `decks` & typed facets: `decks`, `deck_cards`, materialized `deck_facets`, `smart_tags` (boolean query parser & AST evaluator in `@qrim/shared`), and `POST /v1/decks/import/crds` (`crds` YAML importer with `mang[er/ez]` and `petit(e)` variant expansion), Drizzle migration `0002_lowly_dormammu.sql`.
- **Phase 1, Slice 3 (`srs` + `loadouts`) & `identity` Follow-Up (OAuth + Scoped PATs):**
  - `srs` module: FSRS-6 (`ts-fsrs@6.0.1`, 21-parameter DSR model) scheduler + `fsrs-rs` WASM optimizer adapter, direction-separated `cards`, timezone/day-cutoff sibling burying, append-only `review_log`, `/v1/srs/*` & `/v1/reviews*` OpenAPI routes (including idempotent `POST /v1/reviews/batch`), Drizzle migration `0003_abandoned_sway.sql`.
  - `loadouts` module: saved training presets (`loadouts` table, slug/UUID lookup, smart-tag & facet filtering, `maxNew`/`maxReviews` caps, contrast interleaving), built-in `"Today"` auto-loadout (`/v1/loadouts/today`, `/v1/loadouts/{id}/due`), Drizzle migration `0004_neat_green_goblin.sql`.
  - `identity` follow-up: Better Auth `socialProviders` (`github`, `google`) + `GET /v1/auth/providers`, scoped Personal Access Tokens (`personal_access_tokens`, Drizzle migration `0005_nosy_solo.sql`, `qrim_pat_*` SHA-256 hashed tokens, `requireScope(...)` middleware, `/v1/me/tokens*` CRUD).
- **Phase 1, Slice 4 (Auto-enroll SRS & Hydrated Loadout Due Queue — `#1`):**
  - `DecksService.addCard` and `DecksService.importCrdsDeck` auto-enroll `receptive_recall` (`l2_to_l1`) + `productive_typed` (`l1_to_l2`) SRS cards by default (`enrollSrs: true`), plus `POST /v1/decks/{id}/enroll` for idempotent bulk deck enrollment.
  - `GET /v1/loadouts/{id}/due` (including `id=today`) batch-hydrates `StudyCardContent` (`front`, `back`, `acceptedAnswers`, `languageCode`, `facets`) via `DecksService` / `LexiconService` and 4-grade FSRS-6 `preview` via `SrsService.previewCard`.
- **Phase 1, Slice 5 (Web UI & Test Foundation — `#3`):**
  - Wired `@nuxt/ui` v4 + Tailwind CSS v4 (`apps/web/app/assets/css/main.css` `@theme inline` semantic tokens & multi-script/IPA font stacks per `docs/design-system.md` & `ADR-0012`), wrapped `app.vue` in `<UApp>`, added `layouts/default.vue` and responsive `layouts/app.vue` (`ADR-0013` 4-tab mobile bottom bar with `min-h-11` targets + collapsible `220px` desktop rail), and migrated `/login` and `/app/settings` onto Nuxt UI v4.
  - Configured `vitest` + `happy-dom` + `fake-indexeddb` (`apps/web/vitest.config.ts`) with unit tests for `openQrimOfflineDb()` and `useWorkspaceStore()`.
- **Phase 1, Slice 6 (Web Offline Review Queue & Local FSRS-6 Session — `#4`):**
  - Added `ts-fsrs@^6.0.1` to `@qrim/web` and upgraded `apps/web/app/lib/offline-db.ts` (DB v2) to persist hydrated `LoadoutDueCard` records (with session `position` ordering) in `active_cards` (`by-loadout` index) and full canonical `SubmitReviewItem` payloads in `pending_reviews` (`by-created-at` index).
  - Added `apps/web/app/queries/reviews.queries.ts`, `useReviewQueue()` (shared `syncState` discriminated union, auto-flush every 5 queued reviews, on session completion, on `window` `online`/`focus`, and on `document` `visibilitychange`, deleting confirmed `reviewId`s before invalidating `queryKeys.loadouts.all`, `queryKeys.reviews.all`, and `queryKeys.decks.lists()`), and `useReviewSession(loadoutId)` (prefetch + IndexedDB offline fallback, local FSRS-6 grading with UUIDv7 `reviewId`s, and `< 1 day` intra-session tail re-queuing).
  - Added Vitest + `fake-indexeddb` coverage in `offline-db.test.ts` and `use-review-session.test.ts`.
- **Phase 1, Slice 7 (Interactive `/dev/ui-preview` Prototype & Reusable UI Kit — `#18`):**
  - Added reusable presentational components: `ShortcutKbd`, `SyncStatusBadge`, `CompetenceBadge` (`components/ui/`), `LoadoutCard`, `StudyCardShell`, `GradeBar`, `ComposeLegend`, `AccentScriptBar`, `DiffFeedback` (`components/practice/`), and `TheorySplitPane`, `SideNoteCard` (`components/courses/`).
  - Added dev-gated `/dev/ui-preview` (`apps/web/app/pages/dev/ui-preview.vue`, gated by `import.meta.dev` / `runtimeConfig.public.enableUiPreview`) with realistic French A1 mock data (`apps/web/app/lib/mock-french-a1.ts`), live `@qrim/input-mapping` `applyAt()` compose typing, touch-first `44px+` controls, desktop keyboard shortcuts (`Space`, `Enter`, `1-4`, `Ctrl+P`, `Ctrl+/`, `Escape`), and Vitest component smoke tests.
- **Phase 1, Slice 8 (Web Study Workspace: `/app` Dashboard, Loadouts Manager & 4-Grade Flashcard Session — `#5`):**
  - Added `apps/web/app/lib/shortcuts.ts` (`ADR-0013` focus-yielding keyboard shortcut manager with `allowInInput`, IME composition guard, and Vitest tests).
  - Added `apps/web/app/queries/loadouts.queries.ts` and `useLoadouts()` composable (Today due counts, pinned loadouts, IndexedDB offline cache awareness, and loadout CRUD mutations).
  - Wired `layouts/app.vue` with `Loadouts` desktop nav link and `SyncStatusBadge` connected to `useReviewQueue()`.
  - Built `/app` (`pages/app/index.vue` covering all `Spec 01` states: `loading`, `empty_no_decks`, `all_caught_up`, `ready_with_due`, `offline_cached`, `sync_error`), `/app/loadouts` (`pages/app/loadouts/index.vue` loadout preset manager), and `/app/study/[loadoutId]` (`pages/app/study/[loadoutId].vue` distraction-free 4-grade flashcard session with `FlashcardPrompt.vue`, FSRS-6 interval previews, intra-session `"Re-visiting"` badge, and calm `session_complete` summary).
- **Phase 1, Slice 9 (Web Typing Quiz, Pure Grader & Compose Input — `#6`):**
  - Added pure NFC-normalized typed-answer grader `gradeTypedAnswer` in `@qrim/shared` (`packages/shared/src/typing-grader.ts` + table-driven `typing-grader.test.ts`) supporting synonym/variant matching, Unicode-codepoint Levenshtein similarity (`>= 0.7` `close` -> `2 Hard`, `< 0.7` `incorrect` -> `1 Again`), and `approximate` (`accent_mismatch` -> `3 Good` with `accentWarning: true`) vs `strict` (falls through to Levenshtein) diacritic modes.
  - Extended `useWorkspaceStore()` with `accentMode: 'approximate' | 'strict'` and `setAccentMode`, added `useInputMapping()` (`apps/web/app/composables/use-input-mapping.ts`) with UTF-16 <-> codepoint cursor mapping and `AccentScriptBar` caret insertion, and updated `DiffFeedback.vue` (reusing `TypedAnswerOutcome`) and `GradeBar.vue` (`data-suggested` + screen-reader label).
  - Added `TypingQuiz.vue` (`text-base` input preventing iOS auto-zoom, live `e/` -> `é` compose legend, `Ctrl+P` toggle with `allowInInput: true`, `AccentScriptBar`, `"Switch to Flip Card"` fallback, `Approx`/`Strict` accent toggle, and non-auto-advancing `DiffFeedback`) and integrated it into `/app/study/[loadoutId]` with `cardAttemptKey` reset on intra-session re-queuing and Vitest coverage.
- **Phase 1, Slice 10 (CSV Deck Import, Per-Deck Export & Full Account Portability — `#2`):**
  - Added pure RFC 4180 CSV parser and serializer (`packages/shared/src/csv.ts`) with row-accurate error reporting, CRLF/LF normalization, quoted field support, and `""` escape handling.
  - Added `parseCsvDeck`, `deckExportBundleToCsv`, `deckExportBundleToMarkdown`, `reviewLogsToCsv`, and `reviewLogsToJsonl` (`packages/shared/src/csv-deck.ts`) supporting case-insensitive header mapping (`front`/`term`, `back`/`translation`/`translations`, `tags`, `accepted_answers`), positional fallback (`0=front, 1=back, 2=tags, 3=accepted_answers`), variant expansion (`mang[er/ez]`, `petit(e)`), and lossless round-trip export/re-import with table-driven tests.
  - Implemented backend endpoints: `POST /v1/decks/import/csv` (RFC 4180 parser, facet extraction, variant expansion, SRS auto-enrollment), `GET /v1/decks/{id}/export?format=json|markdown|csv` (ownership/public check with `Content-Disposition`), `GET /v1/reviews/export?format=jsonl|csv` (caller's immutable `review_log` ordered by `reviewTime ASC`), and `GET /v1/me/export` (aggregating profile, decks, smart tags, loadouts, SRS cards, and review logs via service interfaces).
- **Phase 1, Slice 11 (Web Decks Manager, Faceted Search & Calm Retention/Portability Stats — `#7`):**
  - Added centralized query keys & typed queries (`apps/web/app/queries/keys.ts`, `decks.queries.ts`) and domain composables (`useDecks`, `useDeckDetail`, `useDeckCards`, `useSmartTags`, `useSrsStats`, `usePortability`).
  - Built responsive `FacetFilterBar.vue` (faceted tag pills with aggregate counts, search input, and smart tag switcher) and `DeckImportModal.vue` (`crds` YAML & CSV import with auto-enrollment, variant expansion, and file drag/pick).
  - Built `/app/decks` (touch-first stacked cards on `< 768px`, structured table on `md:`+, deck CRUD, CRDS/CSV import/export, and SRS sync) and `/app/decks/[id]` (deck detail, facet/smart tag filtering, card CRUD with accepted answers and facet pills, and SRS enrollment).
  - Built `/app/stats` (calm editorial overview of DSR states: `new`, `learning`, `review`, `relearning`, FSRS-6 parameter optimization readiness at 1,000 reviews, and one-click review/account export downloads without gamification dark patterns).
  - Added full Vitest coverage (`use-decks.test.ts`, `use-smart-tags.test.ts`, `use-srs-stats.test.ts`, `use-portability.test.ts`, `FacetFilterBar.test.ts`).
- **Phase 2, Slice 1 (`@qrim/markdown` Extended Markdown, `qrim.yaml` Manifest & ProseMirror Serializer — `#8`):**
  - Added `CourseManifestSchema`, `CourseExerciseSpecSchema` (discriminated union on `cloze | multiple_choice | word_bank | typed`), `CourseBundleUploadSchema`, and `BLOCK_ID_PATTERN` in `@qrim/shared` (`packages/shared/src/courses.ts`), keeping plain Zod objects/discriminated unions compatible with `@hono/zod-openapi`.
  - Added pure runtime-agnostic `@qrim/markdown` modules using `yaml`, `remark-stringify`, and `@qrim/shared`: `manifest.ts` (`parseCourseManifest`, `parseCourseExercisePayload`, `parseCourseExerciseYaml` with YAML line/column/path diagnostics and semantic checks), `block-ids.ts` (trailing `{#block-id}` extraction/validation, deterministic `auto-<kind>-<index>` fallbacks, duplicate-ID diagnostics), and `prosemirror.ts` (pure ProseMirror JSON types, lossless `markdownToProseMirrorDoc` & `proseMirrorDocToMarkdown` supporting CommonMark, GFM tables, marks, `blockId` attrs, `:word`, `:theory`, `::audio`, and `:::exercise` blocks) with colocated table-driven tests.
- **Phase 2, Slice 2 (Backend `courses` Module: Bundle Compiler, JSONB Graph & CEFR Competence — `#9`):**
  - Added Drizzle schema & migration `0006_uneven_leper_queen.sql` for `courses`, `course_revisions`, `course_can_dos`, `course_units`, `course_lessons`, `theory_nodes`, `course_exercises`, and `user_lesson_progress` (UUIDv7 PKs, ProseMirror JSONB ASTs, `blockIds` JSONB, relational `theory <-> exercise` links).
  - Implemented `apps/api/src/modules/courses` (`schema.ts`, `repository.ts`, `service.ts`, `routes.ts`, `index.ts`) consuming only the `SrsService` public interface: transactional `POST /v1/courses/bundles` compiler validating `:theory[...]{ref}`, exercise, and unit file references (`422` diagnostics) + emitting `course.compiled` outbox events; `ETag`/`304` cached read endpoints (`/v1/courses`, `/{slugOrId}`, `/lessons/{lessonSlug}`, `/theory/{theorySlug}`); `POST .../progress` with optional SRS enrollment; and deterministic `GET .../competence` (`not_started` -> `in_progress` -> `covered` -> `demonstrated`).
  - Added unit and HTTP route tests (`service.test.ts`, `routes.test.ts`) and updated OpenAPI 3.1 / `@qrim/client` SDK.
- **Phase 2, Slice 3 (Backend `annotations` Module & Resilient Block Anchors — `#10`):**
  - Added `resolveAnnotationAnchor(markdown, { blockId?, selector? })` in `@qrim/markdown` (`packages/markdown/src/anchor-selector.ts`) with `{#block-id}` primary match, W3C `TextQuoteSelector` (`exact` + `prefix`/`suffix`) fallback, and `orphaned: true` preservation for the *"Archived Notes"* footer (`Spec 03`).
  - Added `@qrim/shared` DTOs (`packages/shared/src/annotations.ts`) and extended `AccountExportBundleSchema` with `annotations` and `userCourseChapters`.
  - Added Drizzle schema & migration `0007_living_kinsey_walden.sql` for `annotations` and `user_course_chapters` (zero `theory_overlays` or 3-way merge tables per `ADR-0014` / `IDEA-002`).
  - Implemented `apps/api/src/modules/annotations` (`schema.ts`, `repository.ts`, `service.ts`, `routes.ts`, `index.ts`): CRUD for bookmarks/highlights/side-by-side notes, `[[type:id]]` wikilink extraction & `GET /v1/annotations/backlinks`, `/v1/courses/{courseId}/chapters` personal notebook chapters compiled to ProseMirror JSONB, strict per-user ownership (`403`/`404`), `outbox_events`, and integration into `GET /v1/me/export`.
- **Phase 2, Slice 4 (Web TipTap MIT Note Editor & Block-Anchored Course Renderer — `#11`):**
  - Added MIT-only TipTap v3 dependencies (`@tiptap/core`, `@tiptap/pm`, `@tiptap/vue-3`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`, `@tiptap/extension-image`, `@tiptap/extension-table` — zero `@tiptap-pro/*`) and linked `@qrim/markdown` in `@qrim/web`.
  - Added `apps/web/app/editor/` (`extensions.ts`, `types.ts`, `index.ts`, `blocks/{WordRefChip,TheoryRefPill,AudioBlockPlayer,ExerciseBlockSlot,QrimInlineNodes}.vue`) matching `@qrim/markdown`'s pure ProseMirror JSON schema (`blockId`, `wordRef`, `theoryRef`, `inlineDirective`, `audioBlock`, `leafDirective`, `exerciseBlock`, `containerDirective`, `table`, `image`, `link`, marks) with URL scheme sanitization.
  - Built SSR-safe read-only `QrimDocumentRenderer.vue` (`max-w-2xl`, `font-reading`, `leading-relaxed`, DOM `id` anchors + deep-scroll highlight, `min-h-11` gutter bookmark/note actions, `after-block` slot for `SideNoteCard`, prompt-first inline exercises hiding raw YAML/directives, safe `::audio` players hiding asset paths) and compact `QrimNoteEditor.vue` (TipTap MIT toolbar with `min-h-11` buttons for Bold/Italic/Code/BulletList/Link/Word reference, inline link/word bars, `Cmd/Ctrl+Enter` save, `Escape` cancel, and lossless Markdown round-tripping).
  - Added Vitest suite (`apps/web/app/editor/editor.test.ts`) verifying MIT dependency hygiene, URL sanitization, TipTap schema round-tripping, `{#block-id}` anchoring, zero raw directive/YAML leakage, `:word`/`:theory`/gutter emissions, all 4 exercise types, and `QrimNoteEditor` Markdown round-tripping.
- **Phase 2, Slice 5 (Web Course Reader, CEFR Tree, Non-Modal `TheorySplitPane` & `SideNoteCard` UI — `#12`):**
  - Extended `queryKeys` (`courses`, `annotations`) and added `courses.queries.ts`, `annotations.queries.ts`, `useCourses`/`useCourseTree`/`useCourseLesson`/`useTheoryNode`, and optimistic `useAnnotations`/`useAnnotationBacklinks`/`useCourseChapters` composables.
  - Upgraded `SideNoteCard.vue` (backed by `QrimNoteEditor` + `QrimDocumentRenderer` with `Archived Notes from Earlier Edition` fallback) and `TheorySplitPane.vue` (non-modal `42%` right split column on `lg:`+ / `UDrawer` bottom sheet on `< 1024px`, compiled ProseMirror deep-anchoring, and `card_without_course_theory` ad-hoc card notes), plus `CourseTree.vue` and `InlineExerciseRunner.vue`.
  - Built public SSR routes (`/courses`, `/courses/[slug]`), workspace routes (`/app/courses`, `/app/courses/[slug]`, `/app/courses/[slug]/lessons/[lessonSlug]`, `/app/courses/[slug]/theory/[theorySlug]`, `/app/courses/[slug]/chapters/[chapterId]`), and wired `TheorySplitPane` (`Why?` / `Ctrl+/`) into `/app/study/[loadoutId]` without resetting active quiz state.
  - Added Vitest coverage in `apps/web/app/components/courses/courses.test.ts`.
- **Phase 1 Follow-Up (Editorial `/` Landing Page & Workspace Nav Fix — `#35`):**
  - Replaced the `/` debug scaffold and `/v1/capabilities` JSON dump in `apps/web/app/pages/index.vue` with a calm, editorial landing page using Nuxt UI v4 (`UButton`, `UCard`), `@theme` tokens, `min-h-11` touch targets linking to `/app`, `/login`, and `/courses`, and zero nested `<main>` landmarks.
  - Updated `apps/web/app/layouts/default.vue` header `Workspace` link from `/app/settings` to `/app`, with Vitest smoke tests in `pages/index.test.ts` and `layouts/default.test.ts`.
- **Phase 1 Follow-Up (`1280×800` Responsive Layout Fixes — `#36`):**
  - Kept `/app/decks` header actions (`Import (CRDS / CSV)` and `New Deck`), table `Deck` column (`min-w-56`), and row action buttons (`Sync SRS`, `Open`) single-line and aligned without awkward wrapping while preserving `< 768px` stacked `min-h-11` touch cards.
  - Updated `/app/stats` `Refresh Stats` button to a bordered Nuxt UI `<UButton variant="outline">` with `whitespace-nowrap shrink-0`.
  - Bounded `apps/web/app/layouts/app.vue` desktop navigation rail to `sticky top-0 h-screen` with `overflow-y-auto` on the middle nav so `Settings` remains visible at `1280×800`.
- **Phase 1 Follow-Up (Personal Access Tokens Management UI on `/app/settings` — `#37`):**
  - Added `queryKeys.me.tokens()`, `apps/web/app/queries/tokens.queries.ts`, and `useTokens()` composable (`apps/web/app/composables/use-tokens.ts`) wrapping `/v1/me/tokens*` via `@qrim/client` with automatic TanStack Query cache invalidation.
  - Added `apps/web/app/components/settings/ApiTokensCard.vue` and mounted it on `/app/settings` with touch-first `min-h-11` controls, scoped PAT creation (`PAT_SCOPES` + expiration presets), one-time `qrim_pat_*` secret reveal + copy/dismiss banner, inline revoke confirmation, and Vitest coverage (`use-tokens.test.ts`, `ApiTokensCard.test.ts`).
- **Verified Baseline:** `bun run verify` passes end-to-end (`openapi:generate`, `db:migrate` through `0007`, `typecheck` across root scripts + 6 workspaces, Biome `lint`, all unit + live-Postgres integration tests, and `@qrim/web` Vitest tests).

---

## Next Up: Atomic Rolling Queue (GitHub Issues & Projects v2)

> Run `bun run pm:list` (or `bun run pm:next --agent=antigravity` / `--agent=opencode`) for real-time dependency and claim state. High-level phase goals live in [`docs/plan.md`](plan.md).

1. **Phase 1 Complete (Touch-First + Keyboard-Enhanced Core Study Loop):**
   - Core study workspace screens (`/app`, `/app/loadouts`, `/app/study/[loadoutId]`, `/app/decks`, `/app/decks/[id]`, `/app/stats`) and data portability (CRDS/CSV import/export, review logs, full account backup) landed.
2. **Phase 2 Completion (Pilot Course):**
   - `#8`–`#12` (course engine, `annotations` backend, TipTap MIT editor/renderer, course reader, CEFR tree, `TheorySplitPane`, and `SideNoteCard`) landed; remaining `[human]` milestone is publishing the pilot French A1 course.
3. **Phase 2.5 (Zero-Friction UX & Interaction Overhaul — promoted `IDEA-016`):**
   - Research report, `apps/web` friction audit, `<= 1 click / <= 2 keystrokes` interaction budget, and shortcut map documented in [`docs/research/zero-friction-ux-ui.md`](research/zero-friction-ux-ui.md) and promoted via [`IDEA-016`](ideas/IDEA-016-zero-friction-ux-and-command-system.md) into [`docs/plan.md` §4.5](plan.md#45-phase-25-zero-friction-ux--interaction-overhaul) (`#42`).
4. **Post-v1 Horizon:** Parked in [`docs/ideas/`](ideas/README.md) (`IDEA-001`–`IDEA-015`) with explicit risk factors and unlock triggers.

---

## Local Dev Gotchas

- `bun run verify` automatically loads `.env` (falling back to `.env.example` local defaults), starts `docker compose up -d postgres` if port `5432` is closed, applies Drizzle migrations, regenerates OpenAPI + `@qrim/client`, and runs `typecheck`, `lint`, and all tests.
- To enable or re-sync the **Qrim Agent Roadmap** GitHub Projects v2 board on a new machine, ensure `gh` has the `project` scope (`gh auth refresh -h github.com -s project`) and run `bun run pm:sync-project`.
