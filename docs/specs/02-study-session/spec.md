# Spec 02: Active Study Session (`/app/study/[loadoutId]`)

- **Route:** `/app/study/[loadoutId]` (`loadoutId` = `"today"` or loadout UUID/slug)
- **Composables Consumed:** `useReviewSession(loadoutId)`, `useReviewQueue()`, `useInputMapping(languageCode)`
- **Governing ADRs:** [ADR-0013](../../adr/0013-touch-first-keyboard-layered-ux.md), [ADR-0014](../../adr/0014-side-by-side-notes-and-theory-split-pane.md)

---

## 1. Visual Hierarchy & Layout Zones

Navigation chrome collapses completely during an active session so focus stays 100% on retrieval:

1. **Minimal Top Session Bar (`h-12`):**
   - Left: `Exit` (`✕` tap button / `Escape`) + loadout title.
   - Center: Thin progress bar + calm counter (`12 remaining`).
   - Right: **`Why?`** button (`min-h-11`, opens `TheorySplitPane` when card links to theory or notes; `Ctrl+/`) + `SyncStatusBadge`.
2. **Center Prompt Canvas (`max-w-xl` centered, expands with right `TheorySplitPane` when open):**
   - Facet context pills (`pos:verb`, `cefr:A1`, language variety badge if non-default).
   - **Prompt (`1.5rem`–`2rem`):**
     - `receptive_recall` (`l2_to_l1`): target-language term/chunk (`front`), audio play button if audio exists.
     - `productive_typed` (`l1_to_l2`): source-language gloss (`back`) + prompt label (*"Type in French"*).
3. **Response & Bottom Action Dock (Thumb-pinned on mobile `< 768px`, clean card footer on desktop):**
   - **Flashcard mode (`receptive_recall`):**
     - Before flip: Full-width **`Show Answer`** button (`min-h-12`, `Space` / `Enter`).
     - After flip: Reveals answer + examples + 4-button **`GradeBar`** (`Again`, `Hard`, `Good`, `Easy`) showing exact FSRS-6 next-interval previews (`<10m`, `1d`, `4d`, `11d`).
   - **Typed mode (`productive_typed`):**
     - `ComposeLegend` pill bar (`Compose: ON` tap toggle / `Ctrl+P`, plus collapsible `e/ → é  c, → ç` legend).
     - Text input (`font-size >= 16px` on mobile to prevent iOS auto-zoom!) applying `@qrim/input-mapping` `applyAt()` at caret.
     - Touch-first **`AccentScriptBar`** directly above the mobile virtual keyboard (`é`, `è`, `ê`, `ë`, `à`, `ç`, `œ`) + subtle **`Switch to Flip Card`** fallback button for one-handed mobile commuting.
     - On submit: renders **`DiffFeedback`** + pre-highlights suggested FSRS button in **`GradeBar`** without auto-advancing on mistakes.

```text
Mobile (<768px) — Typed Mode            Desktop (>=1024px) — With "Why?" Open
┌──────────────────────────┐            ┌───────────────────────────┬─────────────────────┐
│ ✕  12 left       [Why?]  │            │ ✕  Morning Verbs  12 left │ Theory: -er Verbs ✕ │
├──────────────────────────┤            ├───────────────────────────┼─────────────────────┤
│   [verb] [A1]            │            │      [verb] [A1]          │ Regular -er verbs   │
│                          │            │     "we are eating"       │ keep 'e' before     │
│   "we are eating"        │            │                           │ -ons after 'g':     │
│                          │            │  Compose: ON (Ctrl+P)     │  nous mangeons      │
│  ┌────────────────────┐  │            │  e/→é  e`→è  c,→ç         │                     │
│  │ nous mangeons|     │  │            │  ┌─────────────────────┐  │ ┌─────────────────┐ │
│  └────────────────────┘  │            │  │ nous mangons        │  │ │ Personal Note   │ │
│  [é][è][ê][à][ç][œ] [⌨]  │            │  └─────────────────────┘  │ │ Soft /ʒ/ sound! │ │
│  [   Check Answer   ]    │            │  Diff: nous mang[+e]ons   │ └─────────────────┘ │
└──────────────────────────┘            │  [1 Again][2 Hard][3][4]  │                     │
                                        └───────────────────────────┴─────────────────────┘
```

---

## 2. Touch & Keyboard Interactions

| Phase | Mobile / Touch | Desktop Keyboard |
|---|---|---|
| Flip flashcard | Tap `Show Answer` (bottom dock) | `Space` or `Enter` |
| Submit typed answer | Tap `Check Answer` or virtual keyboard `Done/Go` | `Enter` |
| Confirm suggested grade after typed check | Tap highlighted grade button (or `Continue`) | `Enter` (confirms suggested grade) or `1–4` / `a,h,g,e` to override |
| Grade flipped flashcard | Tap `Again` / `Hard` / `Good` / `Easy` (`min-h-12` each) | `1`/`a`, `2`/`h`, `3`/`g`, `4`/`e` |
| Toggle compose triggers (`e/` → `é`) | Tap `Compose: ON/OFF` pill | `Ctrl+P` (`allowInInput: true`) |
| Insert special character | Tap character chip in `AccentScriptBar` | Compose trigger (`e/`) or tap chip |
| Open `"Why?"` theory & personal note | Tap `Why?` in top bar | `Ctrl+/` (`allowInInput: true`) |
| Exit session & flush queue | Tap `✕` | `Escape` (closes `Why?` first if open, otherwise exits) |

---

## 3. Screen Anti-Patterns

- **NEVER auto-advance on `incorrect`, `close` (Levenshtein `>= 0.7`), or `accent_mismatch` answers.** Always hold on `DiffFeedback` until the learner explicitly taps a grade/`Continue` or presses `Enter` / `1–4`.
- **NEVER use `<input>` font-size smaller than `16px` (`text-base` / `text-lg`)** — iOS Safari forcibly zooms the viewport on `< 16px` inputs and breaks bottom-dock layout.
- **NEVER lose typed input or diff feedback state** when the learner opens or closes the `"Why?"` theory drawer/split-pane.
