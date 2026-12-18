# ADR-0014: Side-by-Side Personal Notes & Non-Modal Theory Split-Pane (No Inline Overlays in v1)

- **Status:** Decided
- **Date:** 2026-12-18

## Context

Two high-friction UX decisions shape how learners read theory and attach personal notes during practice:

1. **How `"Why?"` theory opens mid-exercise:** Opening grammar explanations inside a center-screen blocking modal covers the very sentence/mistake the learner is trying to inspect, and navigating away to a separate page loses active quiz state.
2. **How learners personalize theory:** Allowing learners to directly edit canonical course text inline (3-way `{#block-id}` overlay merges) creates software-style merge conflicts whenever a course author restructures or updates a chapter.

## Decision

1. **Theory opens in a persistent Split-Pane on desktop and a Bottom Sheet on mobile — never a center modal:**
   - On desktop (`>= 1024px`, `lg:`), `"Why?"` (`Ctrl+/`) opens a right-hand `TheorySplitPane` (`40%–45%` width) beside the active exercise (`55%–60%` width), keeping the learner's typed input, diff feedback, and grade buttons visible and interactive simultaneously.
   - On tablet/mobile (`< 1024px`), `"Why?"` opens a swipeable, non-destructive **Bottom Sheet (`USlideover` / `UDrawer`)** (`75vh` default snap) over the session without unmounting or resetting quiz state.
2. **Personal notes live *beside* canonical text — zero inline canonical mutations in v1:**
   - Canonical course lessons and theory nodes are read-only in v1.
   - Learners attach bookmarks, text highlights, and personal Markdown notes **beside** (desktop right margin / collapsible inline callout card on mobile) any `{#block-id}` paragraph, rule, or card, plus standalone personal notebook chapters.
   - Inline local theory overlays and 3-way merge conflict resolution are **parked in [`IDEA-002`](../ideas/IDEA-002-inline-theory-overlays-3way-merge.md)**.

## Consequences

- **Easier:** Zero 3-way merge conflict states for learners; upstream course updates deploy cleanly without ever breaking or conflicting with a learner's personal notes.
- **Better Pedagogy:** Learners can compare their exact mistake in an exercise side-by-side against the explaining grammar table and jot down a personal mnemonic without losing their place.
