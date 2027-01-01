# Zero-Friction UX/UI: Research Report & Qrim UI Overhaul Blueprint

> **Scope:** Synthesizes human-factors ergonomics, speed-first software benchmarks (**Linear**, **Superhuman**, **Raycast**, **Anki**, **Mochi**, **RemNote**, **Readwise Reader**), and a concrete file-by-file friction audit of `apps/web`—defining an actionable **Phase 2.5** overhaul where every primary learner action is **1 click or 1–2 keystrokes away** on both desktop and mobile (`ADR-0013`).

Related documents: [Design System](../design-system.md) · [IDEA-016: Zero-Friction UX Overhaul](../ideas/IDEA-016-zero-friction-ux-and-command-system.md) · [Execution Plan (Phase 2.5)](../plan.md#45-phase-25-zero-friction-ux--interaction-overhaul) · [ADR-0012: Nuxt UI v4](../adr/0012-frontend-ui-library.md) · [ADR-0013: Touch-First + Keyboard-Layered UX](../adr/0013-touch-first-keyboard-layered-ux.md) · [ADR-0014: Side-by-Side Notes & Theory Split-Pane](../adr/0014-side-by-side-notes-and-theory-split-pane.md) · [Language Learning Research](./language-learning-techniques.md)

---

## 1. Principles of Zero-Friction UX/UI (Research & Industry Synthesis)

Zero-friction software minimizes two distinct costs on every action: **cognitive load** (deciding *what* to click or *where* something lives) and **motor load** (distance, precision, modal round-trips, and waiting for spinners).

### 1.1 Foundational Human-Factors Laws & Thresholds

| Principle | Core Finding | Design Rule for Qrim |
|---|---|---|
| **Hick's Law** | Decision time grows logarithmically with the number and complexity of visible choices. | Keep **1 obvious primary CTA** per surface/row. Tuck low-frequency actions (export, edit metadata, delete) into a `···` overflow menu or `Cmd/Ctrl+K`. |
| **Fitts's Law** | Target acquisition time scales with distance and shrinks with target size; screen edges and bottom thumb zones are the fastest to hit. | Minimum `44x44px` (`min-h-11`) hit areas on touch (`ADR-0013`), bottom-pinned action docks on mobile, and **spatially fixed** `Show Answer` / `GradeBar` coordinates that never jump between cards. |
| **Doherty Threshold (`< 400ms`) & Optimistic UI (`0ms`)** | Interactive pace breaks once responses feel sluggish (~100ms–400ms perception cliff). | Apply **optimistic updates** for card edits, deletes, pins, notes, and reviews. Replace blocking `window.confirm(...)` popups and modal spinners with instant local feedback + **5-second Undo toasts**. |
| **Progressive Disclosure** | Showing every option upfront overwhelms beginners without helping experts. | Default to clean, calm states (smart defaults, automatic SRS enrollment). Reveal advanced filters, raw facet syntax, and FSRS inspector knobs only when expanded. |
| **Direct Manipulation & Inline Editing** | Full CRUD page/modal cycles (`click → modal → form → save → reload`) break context and multiply effort. | Edit card fronts/backs/answers **directly in table rows** (or inline inside study via `E`), add cards from a persistent **Tab-through quick-add bar**, and autosave lightweight edits. |
| **Monodal Focus** | Ambient navigation, sidebars, breadcrumbs, and dense metadata pull attention off retrieval cues during recall. | During active study (`/app/study/[loadoutId]`), occupy the **full viewport** with only stimulus, response, minimal progress, `"Why?"`, and fixed dock. |
| **Spatial Continuity** | Rendering feedback far from the element that triggered it forces repeated eye-scans and disorientation. | Open `:word` glosses as **anchored popovers** directly beside the tapped word—never as a top-of-page banner. Keep `TheorySplitPane` inline beside the exercise (`ADR-0014`). |

### 1.2 Lessons from Speed-First Software Benchmarks

- **Linear (navigation & command velocity):**
  - **Global Command Palette (`Cmd/Ctrl+K`)** flattens the entire navigation tree: jump to any deck, course, lesson, loadout, or action in 2–3 typed characters.
  - **Two-key `G` navigation chords** (`G T` Today, `G C` Courses, `G D` Decks, `G L` Loadouts, `G S` Stats, `G ,` Settings) let users cross the app without lifting hands off the keyboard.
  - **Universal Quick-Capture (`C`)** adds a card from anywhere without navigating away from the current screen.
  - **Discoverable Shortcut Sheet (`?`)** documents every active binding in the current context.
  - **Optimistic mutations + Undo toasts** make every edit feel local and instantaneous.
- **Superhuman & Raycast (triage & ranking):**
  - **Frecency ranking** inside the command palette keeps the learner's most-used decks and actions pre-selected on open.
  - **Contextual scoping** prioritizes actions for the active screen/item first (e.g., inside a deck, "Study this deck" and "Add card" float to the top).
  - **Home-row triage** turns repetitive multi-card loops into muscle memory with zero mouse travel.
- **Anki, Mochi, RemNote & Readwise Reader (SRS & reading flow):**
  - **Anki:** Unmatched review throughput (`Space` → `1–4`), plus **in-session Undo (`Z`)**, **inline Edit (`E`)**, and **Bury/Suspend (`B`)** so learners fix typos and accidental grades without breaking flow.
  - **Mochi:** Modern, low-chrome card aesthetics that strip legacy clutter while staying keyboard-fast.
  - **RemNote:** Seamless **reading-to-SRS** loop—turning a rule, word, or note into a reviewable card in one gesture instead of juggling separate apps.
  - **Readwise Reader:** Fast keyboard list/document triage (`J`/`K`/`Enter`, `/` search) paired with low-friction highlighting and anchored notes.

### 1.3 Alignment with Qrim's Settled ADRs & Guardrails

Zero-friction design reinforces—and never overrides—Qrim's architecture:

- **`ADR-0012` (Nuxt UI v4 + Tailwind CSS v4):** Build the command palette, toasts, overflow menus, and anchored popovers from Nuxt UI v4 (`UCommandPalette`, `UToast`/`useToast`, `UDropdownMenu`, `UPopover`) and `@theme` tokens—zero competing libraries.
- **`ADR-0013` (Touch-First + Keyboard-Layered UX):** Every keyboard shortcut pairs with an obvious `>= 44px` touch equivalent (e.g., quick-search/command button in the mobile header, persistent bottom dock, swipe/tap actions) and `<kbd>` hints stay `hidden md:inline-flex`.
- **`ADR-0014` (Non-Modal `TheorySplitPane` & Side-by-Side Notes):** Keep theory and personal notes visible beside the prompt/lesson rather than inside center modals.
- **Calm Editorial Tone (`docs/design-system.md`):** Speed comes from removing chrome and latency—**never** from streaks, XP bars, confetti, or auto-advancing past mistakes.

---

## 2. Concrete Friction Audit of Qrim's Current UI (`apps/web`)

An inspection of `apps/web/app/` identified five structural friction clusters making the current UI feel clunky and high-effort:

### 2.1 Missing Global Command & Shortcut Backbone
- **No command palette or chord navigation:** `apps/web/app/layouts/app.vue` exposes only static sidebar/bottom links—there is no `Cmd/Ctrl+K` palette, no `G`+key chord navigation, no `?` shortcut help overlay, and no universal `C` quick-capture.
- **Mobile navigation gap:** `apps/web/app/layouts/app.vue` hides `Loadouts` on mobile (`desktopOnly: true`), forcing mobile users to go through `Today` or guess URLs to manage presets.
- **Incomplete shortcut engine:** `apps/web/app/lib/shortcuts.ts` supports only single-key bindings (no multi-key chords like `g d`, no central registry for rendering a live `?` help overlay).
- **Zero shortcuts on management screens:** `pages/app/decks/index.vue`, `pages/app/decks/[id].vue`, `pages/app/loadouts/index.vue`, `pages/app/courses/index.vue`, `pages/app/courses/[slug]/index.vue`, and `pages/app/stats/index.vue` register no keyboard shortcuts (`/` search, `J`/`K`/`Enter` row navigation, `C` create).

### 2.2 Modal-Heavy CRUD & Slow Capture
- **Heavy 6-field card modal:** `apps/web/app/pages/app/decks/[id].vue` requires opening a full `UModal` with raw comma-separated inputs (`acceptedAnswers`, `topics`, `grammar`, `userTags`) for **every single card**. There is no inline row editing, no sticky rapid-entry bar (`Front → Tab → Back → Enter`), no **"Save & Add Another"** mode, and no global quick-capture.
- **Blocking browser dialogs & silent destructive deletes:** `decks/index.vue` and `decks/[id].vue` call raw `window.confirm(...)` on delete, while `loadouts/index.vue` deletes **immediately with zero confirmation and zero Undo toast**.
- **No global toast or optimistic mutation layer:** Forms block on server spinners (`isSubmitting`) and fail into inline modal alerts instead of optimistic cache updates with graceful rollback and non-intrusive `useToast()`Undo notifications.

### 2.3 Dead Ends & Multi-Hop Workflows
- **Cannot study a deck in 1 click:** Neither `apps/web/app/pages/app/decks/index.vue` nor `apps/web/app/pages/app/decks/[id].vue` has a **"Study"** button—learners must manually create a Loadout or hunt through `Today`.
- **Exposed backend plumbing (`Sync SRS` / `Enroll SRS`):** `decks/index.vue` and `decks/[id].vue` place manual `Sync SRS` / `Enroll SRS` buttons prominently on every row/header even though cards already auto-enroll by default (`enrollSrs: true`).
- **Loadout builder drops sources & filters:** `apps/web/app/pages/app/loadouts/index.vue` hardcodes `sources: { deckIds: [], smartTagIds: [], smartTagQueries: [] }` and `filters: { includeFacets: [], excludeTags: [] }` inside its create/edit modal—users cannot pick decks or facets when creating a loadout, nor save a filtered deck view directly as a loadout.
- **Inaccurate & dead-end `LoadoutCard`:** `apps/web/app/pages/app/index.vue` passes hardcoded `language-code="all"` to `LoadoutCard.vue`, and `LoadoutCard.vue` disables the `Study` button whenever `totalDue === 0` without offering a quick "Practice Anyway" action.

### 2.4 Study Session Flow Breakers
In `apps/web/app/pages/app/study/[loadoutId].vue`, `apps/web/app/components/practice/StudyCardShell.vue`, and `apps/web/app/components/practice/TypingQuiz.vue`:
- **No Undo (`Z` / `Cmd+Z`):** An accidental `Again` or `Easy` keypress permanently logs a review with no one-key reversal.
- **No in-session card Edit (`E`) or Bury/Suspend (`B`):** Fixing a typo or deferring a sibling/noisy card forces exiting the session, navigating to `/app/decks`, searching for the card, opening a modal, and losing session position.
- **No 1-click "Accept & add synonym" (`+`) in `TypingQuiz.vue`:** When a valid synonym is rejected, learners cannot append it to `acceptedAnswers` and keep moving.
- **No 1-key personal note focus (`N`):** Adding a mnemonic requires clicking `Why?`, scanning `TheorySplitPane.vue`, clicking `+ Add Personal Note`, and then clicking into the editor.
- **Missed theory resolution:** `Why?` in `/app/study/[loadoutId]` currently always renders `cardFallback` instead of resolving linked course theory nodes when a card originates from a course lesson.
- **Boxed frame instead of monodal viewport:** `StudyCardShell.vue` wraps the active card in a bordered `min-h-[32rem]` box with outer page padding, causing unnecessary visual framing and vertical shifting between prompt, feedback, and `GradeBar` states.

### 2.5 Action Soup, Layout Clipping & Leaked Developer Jargon
- **Row & header action soup:** `decks/index.vue` displays **6 inline action buttons** on every desktop table row (`Export CSV`, `Export JSON`, `Sync SRS`, `Edit`, `Delete`, `Open`), and `decks/[id].vue` stacks **5 header buttons**—violating Hick's Law by giving rare exports/deletes the same visual weight as primary study/add actions.
- **Container clipping:** `apps/web/app/layouts/app.vue` constrains `<main>` to `max-w-4xl`, clipping `apps/web/app/pages/app/courses/[slug]/lessons/[lessonSlug].vue`'s intended `max-w-6xl` expansion when `TheorySplitPane` opens side-by-side.
- **Raw developer syntax leaked to learners:**
  - `topic:*`, `grammar:*`, and free-text `fra` language codes in `decks/index.vue`, `decks/[id].vue`, and `FacetFilterBar.vue`.
  - `"Lexicon ref: <id>"` in `lessons/[lessonSlug].vue`.
  - Raw integer `"Day Cutoff Offset (minutes after midnight)"` and free-text `"Timezone"` in `apps/web/app/pages/app/settings.vue`.
- **Disconnected controls & incomplete flows:**
  - `settings.vue` lacks a light/dark/system theme switcher and default study preferences (`accentMode`, `composeEnabled`), and carries a stray `Home` button.
  - Clicking a `:word` chip in `lessons/[lessonSlug].vue` renders a dismissible banner at the **top of the page** instead of an anchored popover near the tapped word.
  - Lesson completion footer shows `"Study Today's Queue →"` after completing a lesson, but lacks a 1-click **`"Next Lesson →"`** CTA.
  - Raw `<button>` elements are mixed inconsistently with Nuxt UI `<UButton>` across `LoadoutCard.vue`, `StudyCardShell.vue`, `TypingQuiz.vue`, `GradeBar.vue`, and `SideNoteCard.vue`.

---

## 3. Zero-Friction Target Architecture & Improvement Blueprint

### 3.1 Interaction Budget ("Before vs. After")

Target: every frequent workflow takes **`<= 1 click` or `<= 2 keystrokes`** with zero modal ping-pong.

| Core Flow | Current Friction (Before) | Target Zero-Friction (After) | Budget |
|---|---|---|---|
| **Start today's reviews** | Open `/app` → click `Start Today's Session` | `Enter` on `/app` or `Cmd/Ctrl+K → Enter` (frecency #1) | **1 click / 1 key** |
| **Jump to any screen / deck / lesson** | Scan sidebar → navigate list → click row | `Cmd/Ctrl+K` (or mobile search icon) + 2–3 chars, or `G` chord | **2 keys** |
| **Study a specific deck** | Create a Loadout manually → go to Today → click | Click `Study` directly on deck row or header (auto-uses ephemeral deck session) | **1 click** |
| **Add 10 vocabulary cards** | 10× (click `New Card` → 6-field modal → `Save` → wait) | Sticky inline quick-add bar (`Front` → `Tab` → `Back` → `Enter`) or global `C` capture | **0 modals** |
| **Accept a valid synonym mid-quiz** | Exit → Decks → Find card → Edit modal → type CSV → Save | Click **`+ Accept & add synonym`** (or press `+`) right inside `DiffFeedback` | **1 click / 1 key** |
| **Undo an accidental grade** | Permanent mistake in `review_log` (no reversal) | Press `Z` / `Cmd+Z` (or tap `Undo` toast) within session to pop & re-present card | **1 key** |
| **Fix a typo on active card** | Exit → Decks → Search → Edit modal → lose queue place | Press `E` (or tap `Edit` in `···`) for inline drawer/edit, auto-resuming card | **1 key** |
| **Jot a mnemonic while studying** | Click `Why?` → scroll → `+ Add Note` → focus editor | Press `N` (or tap note icon) → opens `TheorySplitPane` with editor **autofocused** | **1 key** |
| **Turn filtered deck view into Loadout** | Go to Loadouts → modal (no source/facet picker!) | Click **`Save filter as Loadout`** directly from `FacetFilterBar` | **1 click** |
| **Delete deck / card / loadout** | `window.confirm(...)` or silent irreversible delete | Instant optimistic removal + **5s `Undo` toast** (zero confirm popup) | **1 click (reversible)** |
| **Search & open a list item** | Mouse to search input → type → click row | Press `/` to focus search → `J`/`K` highlight → `Enter` open | **1–2 keys** |
| **Toggle theme / accent mode** | Missing theme toggle; hunt inside `TypingQuiz` | `Cmd/Ctrl+K` (`theme`, `accent`) or 1-tap toggle in Settings / top bar | **1 click / 2 keys** |

### 3.2 Unified Command & Shortcut Architecture

Extend `apps/web/app/lib/shortcuts.ts` with a **chord-aware global registry** (supporting 2-key sequences like `g d` with a short timeout, IME/editable guards, and metadata for rendering a live `?` Shortcut Sheet).

| Scope | Desktop Shortcut | Action | Mobile Touch Equivalent (`ADR-0013`) |
|---|---|---|---|
| **Global** | `Cmd/Ctrl + K` | Open Command Palette (frecency-ranked navigation + actions + search) | Persistent header search/command button (`min-h-11`) |
| **Global** | `C` | Quick-capture new card (remembers last deck) | `+` FAB / quick-add button in header |
| **Global** | `G T` / `G C` / `G D` / `G L` / `G S` / `G ,` | Chord-jump to Today / Courses / Decks / Loadouts / Stats / Settings | Bottom nav bar (surface `Loadouts` via `Today` tab pill or header chip) |
| **Global** | `?` | Open context-aware Keyboard Shortcuts sheet | Hidden on pure touch; accessible from Settings / menu |
| **Global** | `Esc` | Dismiss top overlay/popover/drawer or exit study | `✕` / backdrop tap / swipe-down drawer |
| **Lists & Tables** | `/` | Focus search/filter input | Visible search bar tap |
| **Lists & Tables** | `J` / `K` / `Enter` | Move focus down/up & open focused item | Full-row tap (`min-h-11`) |
| **Study Session** | `Space` / `Enter` | Reveal answer (or submit/continue when checked) | Bottom-pinned full-width `Show Answer` / `Continue` dock |
| **Study Session** | `1–4` or `A` / `H` / `G` / `E` | Grade `Again` / `Hard` / `Good` / `Easy` | 4-button bottom `GradeBar` (`min-h-12`) |
| **Study Session** | `Z` / `Cmd+Z` | Undo last grade & re-present card | `Undo` button in transient toast / top-bar overflow |
| **Study Session** | `E` | Quick-edit active card inline | `Edit card` in study session `···` menu |
| **Study Session** | `B` | Bury card until tomorrow | `Bury` in study session `···` menu |
| **Study Session** | `N` | Open `TheorySplitPane` & autofocus personal note editor | Note icon button inside `StudyCardShell` header / drawer |
| **Study Session** | `+` (in feedback) | Append typed answer to `acceptedAnswers` & mark `Good` | **`Accept & add synonym`** button in `DiffFeedback` |
| **Study Session** | `Ctrl + /` | Toggle non-modal `TheorySplitPane` | `Why?` button (`min-h-11`) |
| **Study Session** | `Ctrl + P` | Toggle compose mappings (`e/ → é`) | Tappable `Compose: ON/OFF` pill + `AccentScriptBar` |

> **Collision Guard:** When `TypingQuiz` is active after checking an answer, resolve `E` (`Easy` vs. `Edit card`) explicitly in `shortcuts.ts`—keeping `1–4` / `a,h,g,e` strictly for grading during the post-reveal grading window and mapping card editing to `Shift+E` (or `E` only on pre-reveal / dedicated header action) so muscle memory never misfires. Always keep `event.isComposing` and `isEditableTarget` guards enabled.

### 3.3 Prioritized Slice Plan

1. **P0 — Immediate Relief (Highest Perceived Quality Jump):**
   - Global `useToast()` + Undo toast pattern replacing every `window.confirm(...)` (`decks/index.vue`, `decks/[id].vue`) and silent delete (`loadouts/index.vue`).
   - Fix `layouts/app.vue` `<main>` container clipping when `TheorySplitPane` opens (`max-w-4xl` → dynamic `max-w-6xl` / full-bleed study mode).
   - 1-click **"Study this deck"** button on `/app/decks` and `/app/decks/[id]`; hide redundant `Sync SRS` / `Enroll SRS` plumbing behind overflow menu (keep automatic enrollment invisible).
   - Declutter row/header action soup via `UDropdownMenu` (`···`).
   - Study session `Z` / `Cmd+Z` Undo last review + **`+ Accept & add synonym`** in `TypingQuiz` + `N` quick note focus + full-viewport `StudyCardShell` with fixed bottom dock.
2. **P1 — Fluid Workspace & Command Backbone:**
   - Extend `lib/shortcuts.ts` with chord support (`g`+key), global command registry, and `?` shortcut overlay.
   - Build global **`Cmd/Ctrl+K` Command Palette** (`UCommandPalette` / `UModal`) with frecency ordering, quick jump (decks, loadouts, courses, lessons), and contextual actions, plus mobile header trigger.
   - Universal `C` quick-capture modal/sheet for adding a card from any route (remembers last deck).
   - Inline card editing + sticky rapid-entry bar (`Front → Tab → Back → Enter`) in `/app/decks/[id]`, removing the forced 6-field modal loop for normal entry.
   - Complete Loadouts builder with real deck/facet/smart-tag pickers + **"Save filter as Loadout"** directly from `FacetFilterBar.vue`.
   - Surface `Loadouts` cleanly on mobile (e.g., quick tab/pill on `/app` or in mobile command menu).
3. **P2 — Polish, Spatial Continuity & Jargon Cleanup:**
   - Anchored floating popover (`UPopover`) for `:word` chips in `lessons/[lessonSlug].vue` (replacing the top-of-page banner).
   - 1-click **`"Next Lesson →"`** CTA on lesson completion footer, and resolve linked course theory inside `/app/study/[loadoutId]` `Why?` pane when available.
   - Replace raw `fra`, `topic:*`, `grammar:*`, `Lexicon ref:`, free-text `Timezone`, and raw integer `Day Cutoff Offset` with human-readable pickers/labels (`French`, `Greetings`, `4:00 AM`).
   - Add light/dark/system theme toggle and default study prefs (`accentMode`, `composeEnabled`) to `/app/settings`; remove stray `Home` button.
   - Standardize interactive controls onto Nuxt UI `<UButton>` tokens (reducing inconsistent raw `<button>` styling).
