# Spec 04: Course & Chapter Reader (`/app/courses/[slug]` & Lessons)

- **Routes:** `/courses` & `/courses/[slug]` (Public SSR overview) · `/app/courses/[slug]` (Course Tree) · `/app/courses/[slug]/lessons/[lessonSlug]` · `/app/courses/[slug]/theory/[theorySlug]`
- **Composables Consumed:** `useCourses()`, `useCourseLesson()`, `useAnnotations()`
- **Governing ADRs:** [ADR-0012](../../adr/0012-frontend-ui-library.md), [ADR-0013](../../adr/0013-touch-first-keyboard-layered-ux.md), [ADR-0014](../../adr/0014-side-by-side-notes-and-theory-split-pane.md)

---

## 1. Visual Hierarchy & Layout Zones

### A. Course Outline & CEFR Can-Do Tree (`/app/courses/[slug]`)
1. **Course Header:** Title, target language/variety badge, overall CEFR can-do summary (`Covered` vs `Demonstrated` count), and primary **`Continue Next Lesson`** CTA.
2. **Unit Accordion / Vertical Tree (Single-column mobile & desktop `max-w-3xl`):**
   - Each unit lists its **CEFR Can-Do statement** in plain human language (*"Can introduce yourself, ask someone's name, and order coffee politely"*) paired with a **`CompetenceBadge`**:
     - `Not started` (muted)
     - `Covered` (outlined teal — walkthrough & inline exercises attempted)
     - `Demonstrated` (solid emerald — `>= 80%` linked SRS items reached FSRS `review` stability `>= 3d` or next-day `Good` recall)
   - Interleaves canonical lessons, unit grammar reference pages, and any learner-created **Personal Notebook Chapters** (`+ Add Personal Note Page`) clearly badged as `Personal`.

### B. Lesson & Theory Reader (`/app/courses/[slug]/lessons/[lessonSlug]`)
1. **Clean Editorial Canvas (`max-w-2xl` prose measure; zero raw Markdown/YAML visible):**
   - Renders headings, cultural callouts, audio dialogue blocks (`::audio`), tappable `:word` lexicon gloss popups, and `:theory` pills (opening `TheorySplitPane`).
   - Inline `:::exercise` blocks (`multiple_choice` → `word_bank` → `cloze` / `typed`) sit naturally inside the reading flow:
     - **Prompt-first feedback:** First wrong attempt reveals the author's metalinguistic `hint` (*"Check the consonant before -ons to keep the soft /ʒ/ sound"*) before offering `Reveal Answer`.
     - Touch-friendly `AccentScriptBar` appears automatically whenever a `cloze` or `typed` input inside a lesson receives focus.
2. **Side-by-Side Personal Notes (`ADR-0014`):**
   - **Desktop (`xl:` `>= 1280px`):** Anchored `SideNoteCard` items appear in the right margin aligned with their `{#block-id}` paragraph (collapsing gracefully when `TheorySplitPane` opens).
   - **Mobile / Tablet (`< 1280px`):** Anchored `SideNoteCard` items render as compact, warm-bordered inline cards immediately beneath their anchored paragraph, plus a subtle bookmark/note icon in the block margin.
3. **Lesson Completion & Bidirectional Footer:**
   - Completing all inline exercises unlocks **`Complete Lesson & Enroll Cards in Today's SRS`** (marking lesson `Covered` and enrolling vocabulary into FSRS-6).
   - On standalone Theory pages (`/theory/[theorySlug]`), a sticky bottom/footer bar provides **`Practice This Rule`** launching the exercises linked to that theory node.

---

## 2. Touch & Keyboard Interactions

| Action | Mobile / Touch | Desktop Keyboard |
|---|---|---|
| Tap `:word` chip for instant gloss + audio | Tap highlighted word -> popover card | Focus word + `Enter` |
| Open linked `:theory` rule mid-lesson | Tap `:theory` pill or `Why?` on inline exercise | `Ctrl+/` |
| Bookmark or attach note to paragraph | Tap block gutter note icon (`min-h-11`) or select text | `b` (bookmark) / `m` (note) |
| Complete lesson & enroll SRS cards | Tap `Complete Lesson` bottom CTA | `Enter` at lesson footer |
| Launch drills from theory page | Tap `Practice This Rule` | `p` |

---

## 3. Screen Anti-Patterns

- **Never** expose raw Markdown, YAML, `{#block-id}` slugs, or Git terminology anywhere in the reader.
- **Never** allow inline editing of canonical course paragraphs (`ADR-0014` — personal notes always use `SideNoteCard` or separate Personal Notebook pages).
- **Never** mark a CEFR Can-Do as `Demonstrated` merely from clicking through a lesson once—`Covered` and `Demonstrated` must remain visually and honestly distinct.
