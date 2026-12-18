# Qrim v1 Screen Specifications (`docs/specs/`)

> Spec-as-code directory for Qrim's **4 core v1 screens**. AI agents must read the matching `spec.md`, `states.md`, and (when present) `layout.png` wireframe before implementing or modifying any page in `apps/web`.

Related documents: [Design System](./../design-system.md) · [ADR-0013: Touch-First + Keyboard UX](./../adr/0013-touch-first-keyboard-layered-ux.md) · [ADR-0014: Side-by-Side Notes & Split-Pane](./../adr/0014-side-by-side-notes-and-theory-split-pane.md) · [Parked Ideas (`docs/ideas/`)](./../ideas/README.md)

---

## Core v1 Loop Screens

1. **[`01-loadout-selector/`](./01-loadout-selector/spec.md)** — `/app` Home Dashboard & Loadout Picker (pick what to study in 1 tap/keystroke).
2. **[`02-study-session/`](./02-study-session/spec.md)** — `/app/study/[loadoutId]` Active Study Session (flashcard flip, typed recall + mobile quick-tap/accent bar, `e/ → é` compose, diff feedback, 4-grade FSRS bar).
3. **[`03-theory-drawer/`](./03-theory-drawer/spec.md)** — Bidirectional `"Why?"` Theory Split-Pane / Mobile Bottom Sheet + Side-by-Side Personal Notes.
4. **[`04-course-reader/`](./04-course-reader/spec.md)** — `/app/courses/[slug]` & Lesson/Theory Reader (`"Practice this"` launcher, CEFR `Covered` vs. `Demonstrated` tree, and side-margin personal notes).

---

## 3-Layer Mocking & Iteration Workflow

1. **Spatial Wireframes (`layout.png`, optional drop-in):**
   - Sketch rough zones and focus order in Excalidraw / tldraw (or the Obsidian Excalidraw plugin) and export to `docs/specs/<NN-slug>/layout.png`. Multimodal agents inspect `layout.png` directly alongside `spec.md`.
2. **Structured Layout & State Contracts (`spec.md` + `states.md`):**
   - `spec.md` defines regions, visual hierarchy, mobile vs. desktop layout adaptation, touch + keyboard bindings, and screen-specific anti-patterns.
   - `states.md` defines every deterministic state (`loading`, `empty`, `active`, `feedback`, `offline`, `error`) so agents never leave blank screens or unhandled edge cases.
3. **Interactive Prototype (`/dev/ui-preview`):**
   - Mounted in development mode with realistic hardcoded French A1 mock data so touch targets, compose typing, and split-pane transitions can be felt interactively before backend integration settles.
