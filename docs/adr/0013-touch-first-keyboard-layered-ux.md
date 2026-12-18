# ADR-0013: Touch-First Responsive Layouts with Desktop Keyboard Shortcuts Layered On Top

- **Status:** Decided
- **Date:** 2026-12-18

## Context

Qrim's early prototype heritage (`crds`) was a terminal keyboard-only power-user tool. However, Qrim is designed to run cleanly on mobile browsers, PWAs, and a future wrapped/native mobile app without a UX rewrite—while still letting desktop power users review cards and read theory without ever touching a mouse.

Designing desktop-keyboard-first often creates mobile traps: tiny hit targets, hover-only tooltips, multi-column dense tables, and interactions reachable only via `Ctrl+*` shortcuts.

## Decision

Flip the layout rule across all `apps/web` screens:

1. **Design touch-first responsive layouts first (`360px`–`768px` baseline):**
   - Primary actions (Flip, Submit, Continue, 4-grade FSRS buttons, `"Why?"` trigger) must sit in **bottom-reachable thumb zones** on mobile viewports (`< 768px`) with a minimum **`44x44px`** touch target (`min-h-11 min-w-11`).
   - Every keyboard-driven affordance must have an explicit, visible touch equivalent:
     - Compose triggers (`e/` → `é`, `Ctrl+P` toggle) pair with a tappable **On-Screen Accent / Script Bar** (`AccentScriptBar`) and a tap-to-toggle `Compose: ON/OFF` pill.
     - Productive typed recall pairs with an optional **Quick-Tap Word Bank / Reveal Fallback** for mobile commuters who cannot type long strings comfortably one-handed.
   - Zero hover-only information: any gloss, shortcut hint, or facet detail must open on tap/click as well as keyboard focus.
2. **Layer full `crds`-speed desktop keyboard shortcuts unobtrusively on top (`>= 768px`):**
   - `Space` / `Enter` to flip or confirm grade, `1–4` or `a/h/g/e` for `Again / Hard / Good / Easy`, `Ctrl+P` compose toggle, `Ctrl+/` `"Why?"` theory split-pane, and `Escape` to close drawers or exit sessions.
   - Render subtle `<kbd>` shortcut badges inside buttons **only on pointer-fine / `md:`+ viewports** (`hidden md:inline-flex`) so mobile screens stay clean and uncluttered.

## Consequences

- **Easier:** The exact same Nuxt 4 `/app/**` SPA works immediately as an installable mobile PWA and Capacitor/mobile shell later with zero layout rewrite.
- **Constrained:** Agents and contributors may never ship a feature whose primary action relies solely on a keyboard shortcut, hover state, or wide desktop table without a mobile-card / bottom-action equivalent.
