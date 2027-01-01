---
id: IDEA-016
title: Zero-Friction UX, Global Command Palette & Inline Workspace Overhaul
status: promoted
priority: high
risk: low
origin_phase: Phase 2.5 (Pre-Beta UX Overhaul)
risk_factors:
  - Shortcut collisions with active typing inputs, IME composition, or post-reveal grading keys (`e` for Easy vs Edit) if `lib/shortcuts.ts` scoping is sloppy
  - Mobile parity regressions if desktop keyboard shortcuts (`Cmd+K`, `C`, `J/K`, `Z`) ship without `>= 44px` touch equivalents per `ADR-0013`
  - Optimistic UI rollback edge cases when mutating cards or undoing reviews while the IndexedDB offline queue has pending batches
unlock_trigger: "Already met — Phase 1 & Phase 2 core screens landed and dogfooding exposed high interaction friction across decks, loadouts, and study flows"
related_features:
  - Spec 01
  - Spec 02
  - Spec 03
  - Spec 04
  - ADR-0012
  - ADR-0013
  - ADR-0014
---

# IDEA-016: Zero-Friction UX, Global Command Palette & Inline Workspace Overhaul

> **Status: `promoted` → Active Roadmap Track ([Phase 2.5 in `docs/plan.md`](../plan.md#45-phase-25-zero-friction-ux--interaction-overhaul)).** Full research synthesis, current-UI audit, interaction budgets, and shortcut map live in **[`docs/research/zero-friction-ux-ui.md`](../research/zero-friction-ux-ui.md)**.

## Problem Statement

While Qrim's Phase 1 and Phase 2 screens are functionally complete, dogfooding shows high interaction friction: no global `Cmd/Ctrl+K` palette or chord navigation, blocking `window.confirm(...)` dialogs and silent deletes, a heavy 6-field modal for every single vocabulary card, action soup in deck tables, missing 1-click "Study this deck" and incomplete Loadout filters, no Undo/Edit/Bury/Accept-Synonym inside active study sessions, clipped `TheorySplitPane` widths in `layouts/app.vue`, and leaked developer jargon (`topic:*`, `fra`, `Lexicon ref:`, raw minute offsets).

## Core Pillars

1. **Unified Command & Shortcut Backbone (`Cmd/Ctrl+K` + Chords + `?`):**
   - Extend `apps/web/app/lib/shortcuts.ts` with 2-key `G` navigation chords, contextual registry for a `?` shortcut sheet, and a frecency-ranked global Command Palette (`UCommandPalette` / `UModal`) paired with a mobile header trigger.
2. **Optimistic Mutations & Reversible Undo Toasts:**
   - Adopt global `useToast()` with instant optimistic cache updates and 5-second Undo toasts—eliminating every `window.confirm(...)`, modal spinner wait, and silent destructive delete.
3. **Zero-Friction Study Session:**
   - Full-viewport distraction-free `StudyCardShell` with a fixed bottom dock; in-session **Undo last review (`Z` / `Cmd+Z`)**, **Quick Edit (`Shift+E`)**, **Bury (`B`)**, **1-click `"Accept & add synonym"` (`+`)** inside `TypingQuiz`, **1-key `N`** note autofocus in `TheorySplitPane`, and course-theory resolution when studying course cards.
4. **Fluid Decks, Rapid Capture & Complete Loadouts:**
   - 1-click **"Study this deck"** CTA, invisible automatic SRS enrollment (removing `Sync SRS` clutter), `···` overflow menus for rare actions, sticky inline quick-add bar (`Front → Tab → Back → Enter`), inline row editing, universal `C` quick-capture, real deck/facet/smart-tag pickers in Loadouts, and **"Save filter as Loadout"** directly from `FacetFilterBar`.
5. **Spatial Continuity, Layout Fixes & Human Copy:**
   - Remove the `max-w-4xl` clipping inside `layouts/app.vue` when `TheorySplitPane` opens, convert `:word` lesson banners into anchored `UPopover` glosses, add a 1-click **`"Next Lesson →"`** completion button, surface `Loadouts` cleanly on mobile, replace leaked developer strings with human-friendly pickers, and add theme + study defaults to `/app/settings`.

## Exit Criteria

- **Zero** `window.confirm(...)` popups or silent irreversible deletes anywhere in `apps/web`.
- Every top-12 daily flow (start session, jump anywhere, study deck, add cards, accept synonym, undo grade, quick-edit, jot note, save filter as loadout, delete safely, search/open list, toggle theme/accent) completes in **`<= 1 click` or `<= 2 keystrokes`**.
- Full **mobile touch parity** (`>= 44px` hit targets, `ADR-0013`) verified for every new shortcut and palette action.
- Zero raw developer syntax (`topic:*`, `grammar:*`, `fra` free-text inputs, `Lexicon ref:`, raw minute cutoff integers) visible in default learner-facing views.
- `bun run verify` passes end-to-end across all updated composables, shortcuts, and components.
