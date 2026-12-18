# Frontend Conventions (`apps/web` — Thin Nuxt 4 + Vue 3 + TanStack Query + Pinia + TipTap)

> Architecture and coding standards for Qrim's frontend. Built around **thin Vue composables**, deterministic **TanStack Query cache invalidation**, **UI-only Pinia stores**, and an **IndexedDB offline review queue** so components stay clean and future local-first upgrades stay isolated.

Related documents: [AGENTS.md](../../AGENTS.md) · [Global TypeScript Conventions](./typescript.md) · [Design System](../design-system.md) · [Screen Specs](../specs/README.md) · [ADR-0012: UI Library](../adr/0012-frontend-ui-library.md) · [ADR-0013: Touch-First + Keyboard UX](../adr/0013-touch-first-keyboard-layered-ux.md) · [ADR-0014: Side-by-Side Notes & Split-Pane](../adr/0014-side-by-side-notes-and-theory-split-pane.md)

---

## 1. Thin Nuxt 4 Hybrid Architecture

- **Hybrid rendering via `nuxt.config.ts` `routeRules`:**
  - Public SEO routes (`/`, `/courses/**`, `/lexicon/**`) → SSR/ISR calling **only** the public `@qrim/client` OpenAPI endpoints.
  - Authenticated study workspace (`/app/**`) → client-side SPA/PWA (`ssr: false`) for instant transitions, keyboard-first ergonomics, and IndexedDB offline support.
- **Zero Nitro backend:** Never add database connections, auth logic, or domain routes inside `apps/web/server/`. Nuxt is strictly a frontend client of `apps/api`.

### Directory Layout (`apps/web/app/`)

```text
apps/web/app/
├── pages/                    # Thin route views (layout + wiring composables only)
├── components/
│   ├── ui/                   # Thin Qrim wrappers over Nuxt UI v4 / Reka UI primitives
│   ├── practice/             # Flashcard, TypingQuiz, ComposeLegend
│   ├── courses/              # CourseTree, TheorySplitPane
│   └── plugins/              # PluginFrame (sandboxed iframe host)
├── composables/              # Mandatory data & behavior boundary (useDecks.ts, useReviewSession.ts)
├── queries/
│   ├── keys.ts               # Centralized TanStack Query Key Factory
│   └── *.queries.ts          # queryOptions / mutationOptions + invalidation hooks
├── stores/                   # Pinia SETUP stores for shared UI/client state ONLY
├── editor/                   # TipTap (MIT core) extensions & @qrim/markdown adapters
└── lib/
    ├── api.ts                # Configured @qrim/client instance
    ├── offline-db.ts         # IndexedDB schema & queue helpers (idb)
    └── shortcuts.ts          # Global keyboard shortcut manager
```

---

## 2. Three-Layer State Management

Never mix server cache, UI preferences, and offline mutations in one store. Every piece of state belongs in exactly one layer:

| Layer | Tool | What Lives Here | Strict Boundary |
|---|---|---|---|
| **1. Server State** | **TanStack Query** (`@tanstack/vue-query`) | Decks, loadouts, courses, lexicon senses, notes, user stats, retention charts | Never duplicate fetched server objects into Pinia |
| **2. Shared Client / UI State** | **Pinia** (Setup Stores only) | Active practice session pointer, compose toggle (`Ctrl+P`), theory drawer open/split state, theme, sidebar collapse | Never store fetched API collections in Pinia |
| **3. Offline Study Queue** | **IndexedDB** (`idb`) | Prefetched active Loadout cards + unsynced `review_log` entries | Accessed only via `useReviewQueue()` / `useReviewSession()` |

### Layer 1A: Centralized Query Key Factory (`app/queries/keys.ts`)

**Rule:** Components and composables **must never** construct raw query key arrays inline (`['decks', id]`). Every query key comes from `queryKeys` so invalidations never silently miss due to typos or mismatched shapes:

```ts
// apps/web/app/queries/keys.ts
import type { DeckFilters, LexiconSearchFilters } from '@qrim/shared';

export const queryKeys = {
  decks: {
    all: ['decks'] as const,
    lists: () => [...queryKeys.decks.all, 'list'] as const,
    list: (filters: DeckFilters) => [...queryKeys.decks.lists(), filters] as const,
    details: () => [...queryKeys.decks.all, 'detail'] as const,
    detail: (deckId: string) => [...queryKeys.decks.details(), deckId] as const,
  },
  loadouts: {
    all: ['loadouts'] as const,
    list: () => [...queryKeys.loadouts.all, 'list'] as const,
    due: (loadoutId: string) => [...queryKeys.loadouts.all, 'due', loadoutId] as const,
  },
  reviews: {
    all: ['reviews'] as const,
    stats: (range: '7d' | '30d' | 'all') => [...queryKeys.reviews.all, 'stats', range] as const,
  },
  notes: {
    all: ['notes'] as const,
    byTarget: (targetId: string) => [...queryKeys.notes.all, 'target', targetId] as const,
  },
  lexicon: {
    all: ['lexicon'] as const,
    search: (filters: LexiconSearchFilters) => [...queryKeys.lexicon.all, 'search', filters] as const,
    sense: (senseId: string) => [...queryKeys.lexicon.all, 'sense', senseId] as const,
  },
  inputMappings: {
    all: ['input-mappings'] as const,
    byLanguage: (langCode: string) => [...queryKeys.inputMappings.all, langCode] as const,
  },
} as const;
```

### Layer 1B: Query Defaults & Invalidation Matrix

Configure global TanStack Query defaults in `app/plugins/vue-query.ts`:
- `staleTime`: `60_000` (1 min) for user decks/loadouts; `15 * 60_000` for static lexicon/course units.
- `gcTime`: `30 * 60_000`.
- `refetchOnReconnect: true` (automatically refreshes counts after offline sessions flush).
- `retry`: skip retries on `4xx` HTTP responses (`status >= 400 && status < 500`); retry transient `5xx`/network errors up to `2` times.

**Deterministic Invalidation Matrix** (lives inside `useMutation` definitions in `app/queries/*.queries.ts`):

| Mutation | Optimistic Update? | Keys Invalidated on `onSettled` / `onSuccess` |
|---|---|---|
| `createDeck` / `deleteDeck` | Optional on delete (with rollback) | `queryKeys.decks.lists()`, `queryKeys.loadouts.all` |
| `updateDeck` / `addCardToDeck` | Yes on title/tags (rollback on error) | `queryKeys.decks.detail(deckId)`, `queryKeys.decks.lists()` |
| `saveLoadout` | No | `queryKeys.loadouts.list()`, `queryKeys.loadouts.due(loadoutId)` |
| `submitReviewBatch` | **Yes** (advance local session immediately via IndexedDB + `ts-fsrs`) | `queryKeys.loadouts.all`, `queryKeys.reviews.all`, `queryKeys.decks.lists()` |
| `upsertNote` / `deleteNote` | Yes (instant local `SideNoteCard` feedback) | `queryKeys.notes.byTarget(targetId)` |

**Optimistic update rule:** Whenever `onMutate` patches the cache optimistically, it **must** call `cancelQueries`, snapshot `previous`, and restore `previous` in `onError`, then `invalidateQueries` in `onSettled`.

### Layer 2: Pinia (Setup Stores Only, UI State Only)

Always use **Setup Stores** (`defineStore('name', () => { ... })`) for full TypeScript inference:

```ts
// apps/web/app/stores/workspace.ts
import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useWorkspaceStore = defineStore('workspace', () => {
  const composeEnabled = ref(true);
  const theoryDrawerOpen = ref(false);
  const activeTheoryRef = ref<string | null>(null);

  function toggleCompose(): void {
    composeEnabled.value = !composeEnabled.value;
  }

  function openTheory(refId: string): void {
    activeTheoryRef.value = refId;
    theoryDrawerOpen.value = true;
  }

  return { composeEnabled, theoryDrawerOpen, activeTheoryRef, toggleCompose, openTheory };
});
```

### Layer 3: Offline Review Queue (IndexedDB)

1. When starting a Loadout, `useReviewSession(loadoutId)` fetches due cards into IndexedDB (`active_cards` store) so card flips and typing prompts happen at **0ms latency**.
2. Submitting a card grades locally with `ts-fsrs` and appends a `ReviewLogInput` (with client-generated `reviewId: uuidv7()`) into IndexedDB (`pending_reviews` store).
3. A background flusher (triggered on `online`, tab focus, session finish, or every 5 reviews) posts `pending_reviews` to `POST /v1/reviews/batch`, deletes confirmed `reviewId`s from IndexedDB, and invalidates `queryKeys.loadouts.all` and `queryKeys.reviews.all`.

---

## 3. Thin Vue Composables Pattern (Mandatory Boundary)

**Rule:** `.vue` files **never** import `@qrim/client`, `fetch`, `$fetch`, or `offline-db.ts`. All data fetching and mutations are exposed through thin, strongly-typed domain composables (`useDecks`, `useLoadouts`, `useNotes`, `useReviewSession`).

> **Why?** If Qrim upgrades from IndexedDB queue (Option A) to full local SQLite/OPFS or PowerSync later, only `app/composables/` and `app/queries/` change—zero `.vue` components need rewriting.

```ts
// apps/web/app/composables/use-decks.ts
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { CreateDeckInput, DeckFilters } from '@qrim/shared';
import { apiClient } from '~/lib/api';
import { queryKeys } from '~/queries/keys';

export function useDecks(filters: MaybeRefOrGetter<DeckFilters>) {
  const queryClient = useQueryClient();
  const normalizedFilters = computed(() => toValue(filters));

  const decksQuery = useQuery({
    queryKey: computed(() => queryKeys.decks.list(normalizedFilters.value)),
    queryFn: () => apiClient.decks.list(normalizedFilters.value),
  });

  const createDeckMutation = useMutation({
    mutationFn: (input: CreateDeckInput) => apiClient.decks.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.decks.lists() });
    },
  });

  return {
    decks: computed(() => decksQuery.data.value?.items ?? []),
    isPending: decksQuery.isPending,
    error: decksQuery.error,
    createDeck: createDeckMutation.mutateAsync,
    isCreating: createDeckMutation.isPending,
  };
}
```

**Composable rules:**
- Accept reactive inputs via `MaybeRefOrGetter<T>` and resolve with `toValue(...)`.
- Return reactive `ComputedRef` / `Ref` values and clean async action functions—never expose raw Axios/fetch responses.
- Keep each composable focused on one domain (`useDecks.ts`, `useInputMapping.ts`, `useReviewSession.ts`).

---

## 4. Vue Component Rules

1. **`<script setup lang="ts">` exclusively** — no Options API, no `<script>` without `lang="ts"`.
2. **Type-based props & emits:**
   ```ts
   const props = defineProps<{ card: StudyCard; showHints?: boolean }>();
   const emit = defineEmits<{ grade: [rating: 1 | 2 | 3 | 4]; openTheory: [refId: string] }>();
   ```
3. **Keep components small and presentational:** If a component exceeds ~150–200 lines or accumulates non-trivial state logic, extract subcomponents or move logic into a composable / pure helper in `packages/*`.
4. **No direct DOM manipulation** outside TipTap custom node views or `<PluginFrame>`.

---

## 5. Touch-First + Keyboard-Layered Ergonomics & TipTap

- **Touch-first layouts + layered keyboard shortcuts (`ADR-0013`, `app/lib/shortcuts.ts`):** Design mobile-ready thumb zones (`>= 44x44px` hit areas, bottom action docks, tappable `AccentScriptBar`, bottom-sheet drawers on `< 1024px`) first, then layer desktop shortcuts (`1-4` / `a/h/g/e` grades, `Ctrl+P` compose toggle, `Ctrl+/` `TheorySplitPane`) on top with `hidden md:inline-flex` `<kbd>` hints. Global shortcuts must yield when focus is inside `<input>`, `<textarea>`, or `.ProseMirror` (unless `allowInInput: true`, such as `Ctrl+P`, `Ctrl+/`, or `Escape`).
- **TipTap (MIT core) in `app/editor/` (`ADR-0014`):**
  - Use **strictly MIT extensions** (never `@tiptap-pro/*`).
  - Canonical course blocks render read-only via `QrimDocumentRenderer` (`:word`, `:theory`, `::audio`, `:::exercise`) hiding raw Markdown/YAML from learners; personal notes sit **beside** canonical blocks in `SideNoteCard` (inline canonical overlays & Tier 2 `<iframe>` plugins are parked in `docs/ideas/IDEA-002` & `IDEA-005`).

---

## 6. UI Components & Styling (Nuxt UI v4 + Tailwind CSS v4)

Per [ADR-0012](../adr/0012-frontend-ui-library.md), `apps/web` uses **Nuxt UI v4 (`@nuxt/ui`)** and **Tailwind CSS v4** as its default UI system:

- **Default to Nuxt UI v4** for standard application chrome, forms (with Zod validation), dialogs/drawers, command palettes, tables, and layouts—do not copy-paste vendor component libraries into `components/ui/`.
- **Reserve `components/ui/`** for thin Qrim-specific wrappers (e.g., FSRS grading buttons, keyboard shortcut badges) and domain-agnostic helpers. Put language-learning widgets (`Flashcard`, `TypingQuiz`, `ComposeLegend`, `TheorySplitPane`) under `components/practice/` and `components/courses/`.
- **Escape hatch:** Drop down directly to **Reka UI** (the headless primitive layer behind Nuxt UI v4) + Tailwind CSS v4 only when a bespoke interactive widget cannot be cleanly built with Nuxt UI components.
- **Zero raw JS config:** Register Tailwind CSS v4 via `@tailwindcss/vite` in `apps/web/nuxt.config.ts` and configure design tokens (including multi-script/IPA font stacks) using CSS `@theme` directives—never create `tailwind.config.js` or `postcss.config.js`.
- **Keep data access out of UI primitives:** Components in `components/ui/` stay purely presentational; data fetching and mutations live in `app/composables/use*.ts`.
