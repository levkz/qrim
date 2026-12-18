# States 03: Bidirectional Theory Drawer & Side-by-Side Notes

| State | Trigger | Exact UI Behavior |
|---|---|---|
| **`closed`** | Default at session start | Zero layout width consumed; exercise canvas stays centered at optimal `max-w-xl` focus. |
| **`loading_theory`** | Learner taps `Why?` before theory cached | Pane slides open immediately (<150ms) with title & paragraph skeleton; exercise pane does not re-mount. |
| **`theory_with_deep_anchor`** | Card/exercise references `theorySlug#blockId` | Scrolls target `{#block-id}` into upper third of pane with a 2-second subtle highlight ring. |
| **`card_without_course_theory`** | Ad-hoc user deck card has no `theoryRef` | `"Why?"` / `"Notes"` pane shows the card's lexicon sense details, accepted variants, and **`+ Add Personal Note / Mnemonic`** `SideNoteCard` so personal notes work on personal decks too. |
| **`editing_side_note`** | Learner taps `+ Add Note` or `Edit` on `SideNoteCard` | Expands compact TipTap MIT `QrimEditor` inside the `SideNoteCard` (canonical prose above remains untouched); saves optimistically via `useAnnotations()`. |
| **`orphaned_note_fallback`** | Course updated and both `{#block-id}` & `TextQuoteSelector` disappeared | Note is **never deleted**; renders cleanly at the bottom of the theory chapter under *"Archived Notes from Earlier Edition"*. |
