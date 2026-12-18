# ADR-0012: Frontend UI Library & Styling (Nuxt UI v4 + Tailwind CSS v4)

- **Status:** Decided
- **Date:** 2026-12-18

## Context

`apps/web` is a thin Nuxt 4 (Vue 3) hybrid SSR/SPA frontend with strict TypeScript, Biome formatting/linting, a zero-raw-JS rule, keyboard-first practice workflows (`Flashcard`, `TypingQuiz`, `ComposeLegend`, `TheorySplitPane`), and MIT-only TipTap editor requirements.

We evaluated three options sharing the same accessible headless primitive layer (**Reka UI**) and styling engine (**Tailwind CSS v4**):

1. **`shadcn-vue` (`shadcn-nuxt`):** Copy-pasted MIT components living in `apps/web/app/components/ui/`.
2. **`Nuxt UI v4` (`@nuxt/ui`):** Maintained MIT package (including formerly Pro layouts and blocks) built natively for Nuxt 4 on Reka UI + Tailwind CSS v4 + Tailwind Variants.
3. **Raw `Reka UI` + Tailwind CSS v4:** Hand-rolling every styled primitive from scratch.

## Decision

Adopt **`Nuxt UI v4` (`@nuxt/ui`)** paired with **Tailwind CSS v4** (via `@tailwindcss/vite` and CSS-first `@theme` tokens) as the default UI component library and styling system for `apps/web`.

- **Escape hatch:** Because Nuxt UI v4 is built on **Reka UI**, drop down to raw Reka UI + Tailwind CSS v4 only when building bespoke interactive language-learning primitives that Nuxt UI does not fit cleanly.
- **Directory ownership:** Reserve `apps/web/app/components/ui/` for thin Qrim-specific wrappers around Nuxt UI primitives (e.g., FSRS grading buttons, keyboard shortcut badges) rather than copy-pasted vendor primitives. Keep domain practice and course components under `components/practice/` and `components/courses/`.
- **Zero raw JS:** Configure Tailwind CSS v4 via `@tailwindcss/vite` inside `apps/web/nuxt.config.ts` and CSS `@theme` blocks. Do not add `tailwind.config.js` or `postcss.config.js`.

## Consequences

**Easier:**
- Zero copy-paste vendor `.vue` files in git to manually upgrade or scrub for Biome (`useImportType`, `noExplicitAny`, `noNonNullAssertion`, single quotes) and strict `vue-tsc` rules.
- Ships higher-level widgets Qrim needs under MIT (`CommandPalette`, `Dashboard*` layouts, Zod-integrated `Form`, `Modal`/`Drawer`, virtualized `ScrollArea`, and TipTap-compatible `Editor` utilities).
- First-class Nuxt 4 SSR/SPA compatibility and auto-imports; updates flow through `bun update`.
- No lock-in against bespoke practice UX since custom components share the same Reka UI + Tailwind CSS v4 foundation.

**Harder / Constrained:**
- Radical structural changes to standard component DOM trees have slightly more indirection than editing copy-pasted `shadcn-vue` source directly.
- Default styles need deliberate design-token customization (palette, typography with multi-script/IPA fallback stacks, spacing) early so Qrim has a distinct identity.
- Biome (`1.9.4`) compatibility with Tailwind CSS v4 directives (`@import "tailwindcss";`, `@theme inline`) must be checked and scoped if needed when adding the CSS entry point.
- Existing rules still apply strictly: TipTap extensions must remain MIT-only (never `@tiptap-pro/*`), and UI wrapper components must never perform data fetching directly.
