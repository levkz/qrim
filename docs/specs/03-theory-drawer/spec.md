# Spec 03: Bidirectional Theory Drawer / Split-Pane & Side-by-Side Notes

- **Component:** `TheorySplitPane.vue` + `SideNoteCard.vue` (embedded inside `/app/study/[loadoutId]` and `/app/courses/[slug]/lessons/[lessonSlug]`)
- **APIs Consumed:** `GET /v1/courses/{slug}/theory/{theorySlug}`, `GET/POST/PATCH/DELETE /v1/annotations`
- **Governing ADRs:** [ADR-0013](../../adr/0013-touch-first-keyboard-layered-ux.md), [ADR-0014](../../adr/0014-side-by-side-notes-and-theory-split-pane.md)

---

## 1. Responsive Container Behavior (`ADR-0014`)

- **Desktop (`>= 1024px`, `lg:`):** Renders as an inline right-hand column (`42%` width, independent vertical scroll, subtle left border and `surface-subtle` background) beside the active exercise or lesson (`58%` width). Both panes remain simultaneously readable and interactive.
- **Mobile & Tablet (`< 1024px`):** Renders as a swipeable **Bottom Sheet (`UDrawer`)** snapping to `75vh` (expandable to `92vh`) with a drag handle and top-right `✕` close button (`min-h-11 min-w-11`). Closing returns immediately to the exact in-progress exercise input/feedback state.
- **Forbidden:** Never render `"Why?"` inside a centered dialog/modal that dims and blocks the learner's mistake.

---

## 2. Internal Regions & Hierarchy

1. **Header Bar (Sticky inside pane):**
   - Breadcrumb / Theory title (e.g., *"Present Tense: -ger Spelling Rule"*) + `"Open Full Chapter ↗"` link + `✕` close button (`Ctrl+/` or `Escape`).
2. **Canonical Theory Prose (Read-Only in v1):**
   - Rendered via `QrimDocumentRenderer` with clean typography, tables, audio clips, and tappable `:word` lexicon chips.
   - If opened via a deep `{#block-id}` link (e.g., `theory/present-tense#spelling-ger`), scrolls smoothly to and subtly highlights that exact block on open.
3. **Side-by-Side Personal Notes (`SideNoteCard`, `ADR-0014`):**
   - Sits directly below (or in the margin beside) any anchored `{#block-id}` block—distinctly styled with `note-personal` warm border and *"My Note"* label so personal notes are never confused with canonical course text and never cause merge conflicts.
   - Includes `+ Add Personal Note` button on any block or card (even ad-hoc SRS cards without a linked course theory chapter!).
4. **Bidirectional Footer Action:**
   - When viewing a theory node outside an active drill, displays **`Practice This Rule (N exercises)`** button launching a focused mini-session of the linked exercises/cards.

---

## 3. Touch & Keyboard Interactions

| Action | Mobile / Touch | Desktop Keyboard |
|---|---|---|
| Toggle `"Why?"` pane open/closed | Tap `Why?` pill or `:theory[...]` inline link; swipe down sheet to close | `Ctrl+/` (or `Escape` when pane open) |
| Add/edit personal note on block/card | Tap `+ Add Note` (`min-h-11`) -> opens inline `QrimEditor` inside `SideNoteCard` | `m` (when not typing in quiz input) |
| Save personal note | Tap `Save Note` | `Cmd+Enter` / `Ctrl+Enter` |
| Launch targeted practice from theory | Tap `Practice This Rule` | `p` |
