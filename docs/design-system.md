# Qrim Design System & UI Guardrails

> Canonical UI tokens, approved component kit, responsive layout rules, and hard anti-patterns for `apps/web`. Every AI agent and contributor **must** read this file alongside the relevant [`docs/specs/<screen>/`](./specs/README.md) spec before creating or editing Vue components.

Related documents: [ADR-0012: Nuxt UI v4 + Tailwind CSS v4](./adr/0012-frontend-ui-library.md) · [ADR-0013: Touch-First + Keyboard-Layered UX](./adr/0013-touch-first-keyboard-layered-ux.md) · [ADR-0014: Side-by-Side Notes & Theory Split-Pane](./adr/0014-side-by-side-notes-and-theory-split-pane.md) · [Frontend Conventions](./conventions/frontend.md)

---

## 1. Visual Tone: "Calm Editorial Study Studio"

Qrim should feel like a **well-typeset grammar handbook paired with a precision flashcard instrument**—never like a noisy cartoon game or a cluttered enterprise admin dashboard.

- **High signal, low chrome:** During an active study session, 80%+ of visual weight belongs to the target-language prompt, the learner's response, and corrective feedback—not navigation bars or decorative cards.
- **Warm, low-fatigue surfaces:** Warm paper neutrals in light mode and deep ink neutrals in dark mode for comfortable daily reading across Latin, Cyrillic, Arabic, Devanagari, CJK, and IPA scripts.
- **Invisible plumbing:** Markdown directives, YAML manifests, UUIDs, and FSRS math vectors (`D, S, R`) stay under the hood unless the user explicitly expands an advanced inspector on `/app/stats`.

---

## 2. Design Tokens (`apps/web/app/assets/css/main.css`)

Configure all tokens via Tailwind CSS v4 `@theme` directives (zero `tailwind.config.js`):

### Color Semantics

| Semantic Token | Light / Dark Intent | Usage |
|---|---|---|
| `surface-canvas` | Warm off-white (`stone-50`) / Deep slate-ink (`zinc-950`) | Page background |
| `surface-card` | Pure white (`white`) / Elevated ink (`zinc-900`) | Active flashcard, lesson sheet, loadout card |
| `surface-subtle` | Warm tint (`stone-100`) / Muted (`zinc-800/60`) | Theory split-pane, side-by-side personal note card |
| `accent-primary` | Deep indigo-teal (`teal-700` / `teal-400`) | Primary CTA (`Start Today`, `Practice this`), active focus rings |
| `grade-again` | Rose (`rose-600` / `rose-400`) | Grade `1` (`Again`), missed diff deletion spans |
| `grade-hard` | Amber (`amber-600` / `amber-400`) | Grade `2` (`Hard`), accent-mismatch warning banner |
| `grade-good` | Emerald (`emerald-600` / `emerald-400`) | Grade `3` (`Good`), exact match confirmation, `demonstrated` badge |
| `grade-easy` | Sky (`sky-600` / `sky-400`) | Grade `4` (`Easy`) |
| `note-personal` | Warm ochre border (`amber-500/40`) | Distinguishes learner's personal side-by-side notes from canonical course prose |

### Typography & Reading Measure

- **Sans / UI & Multi-Script Stack (`--font-sans`):** `'Inter', 'Noto Sans', 'Noto Sans Arabic', 'Noto Sans Devanagari', 'Noto Sans JP', system-ui, sans-serif` — guarantees crisp IPA diacritics (`ɑ̃`, `ɛ̃`, `ʒ`, `y`) and non-Latin orthographies without tofu boxes.
- **Editorial Serif / Target Prompt Option (`--font-reading`):** Clean humanist proportions (`1.125rem` / `18px` body on lessons; `1.5rem`–`2rem` on active flashcard prompts; `leading-relaxed` `1.65` line height so stacked diacritics never clip).
- **Monospace (`--font-mono`):** `'JetBrains Mono', ui-monospace, monospace` — used strictly for `<kbd>` shortcut hints and compose trigger legends (`e/ → é`).
- **Measure:** Constrain reading & lesson prose to `max-w-2xl` (`65ch`), expanding container to `max-w-6xl` only when the side-by-side `TheorySplitPane` or margin note column is open.

### Responsive Breakpoints & Touch Targets (`ADR-0013`)

- **Mobile (`< 768px`):** Bottom navigation bar (`Today`, `Courses`, `Decks`, `Stats`), bottom-pinned primary study actions (`min-h-11` / `44px` minimum hit area), swipeable bottom-sheet drawers (`75vh`).
- **Tablet / Desktop (`>= 768px` / `>= 1024px`):** Collapsible left navigation rail (`220px` or `64px` icon-collapsed during study), centered study canvas, persistent right-hand `TheorySplitPane` (`42%` width on `lg:`+) and `<kbd>` shortcut badges (`hidden md:inline-flex`).

---

## 3. Approved Component Kit (Strict Boundary)

Agents **must** assemble screens from **Nuxt UI v4 (`UButton`, `UCard`, `UBadge`, `UInput`, `UDrawer`, `USlideover`, `UTabs`, `UForm`, `UModal`)** plus the following approved Qrim components. Do **not** install competing component libraries or write one-off unstyled HTML controls:

| Component | Path | Responsibility |
|---|---|---|
| `ShortcutKbd` | `components/ui/ShortcutKbd.vue` | Renders `<kbd>` hint strictly on `md:`+ pointer devices (`hidden md:inline-flex`) |
| `SyncStatusBadge` | `components/ui/SyncStatusBadge.vue` | Calm offline/pending/synced indicator + manual flush tap target |
| `CompetenceBadge` | `components/ui/CompetenceBadge.vue` | Renders `Not started`, `Covered` (outline), or `Demonstrated` (solid emerald) |
| `LoadoutCard` | `components/practice/LoadoutCard.vue` | One-tap study launcher showing due counts (`New` / `Review`), mode chips, and `Start` CTA |
| `StudyCardShell` | `components/practice/StudyCardShell.vue` | Responsive study frame: top progress + `"Why?"` button, center prompt, bottom action dock |
| `GradeBar` | `components/practice/GradeBar.vue` | 4-button FSRS bar (`Again`, `Hard`, `Good`, `Easy`) with interval labels & `1–4`/`a,h,g,e` hints |
| `TypingQuiz` | `components/practice/TypingQuiz.vue` | Compose-enabled input + mobile quick-tap/reveal fallback + non-auto-advancing diff feedback |
| `ComposeLegend` | `components/practice/ComposeLegend.vue` | Collapsible `e/ → é` trigger strip + tappable `Compose ON/OFF` (`Ctrl+P`) pill |
| `AccentScriptBar` | `components/practice/AccentScriptBar.vue` | Touch-first row of target-language special characters (`é`, `è`, `ê`, `ë`, `ç`, `œ`) inserting at caret |
| `DiffFeedback` | `components/practice/DiffFeedback.vue` | Character/word diff + `approximate` accent warning callout + accepted synonyms list |
| `TheorySplitPane` | `components/courses/TheorySplitPane.vue` | Right split-pane on `lg:`+ / bottom sheet on `< 1024px` showing linked theory & `"Practice this"` |
| `SideNoteCard` | `components/courses/SideNoteCard.vue` | Personal note/mnemonic card anchored **beside** a canonical `{#block-id}` (never mutating canonical prose) |

---

## 4. Hard UI & Product Anti-Patterns (Never Build)

1. **No gamification slop:** Never add streak-fire icons, XP counters, leaderboards, gems/hearts, celebratory confetti, or cartoonish mascots.
2. **Never auto-advance on mistakes or warnings:** When a typed answer is `incorrect`, `close` (typo), or `accent_mismatch`, **freeze on the feedback state** showing `DiffFeedback` and wait for an explicit `Continue` tap or `Enter` / `1–4` keypress. Auto-advancing prevents noticing and self-correction.
3. **Never open `"Why?"` theory in a center modal (`ADR-0014`):** Always use `TheorySplitPane` (right pane on desktop, bottom sheet on mobile) so the exercise remains accessible.
4. **Never mutate canonical course text inline (`ADR-0014`):** Personal notes always render in `SideNoteCard` beside/below the canonical block with subtle `note-personal` styling.
5. **Never leak raw developer syntax to learners:** Do not show raw `:word[...]`, `:::exercise`, YAML frontmatter, UUIDs, or Git commit hashes in learner-facing views.
6. **Never ship keyboard-only traps (`ADR-0013`):** Every action must be operable by thumb on a `375px`-wide mobile screen without a physical keyboard.
