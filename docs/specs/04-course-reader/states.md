# States 04: Course & Chapter Reader

| State | Trigger | Exact UI Behavior |
|---|---|---|
| **`loading`** | Fetching compiled course/lesson JSON | Editorial heading + paragraph skeletons matching `max-w-2xl` measure. |
| **`lesson_in_progress`** | Inline exercises partially completed | Completed inline exercises show emerald check; remaining exercises stay interactive; footer shows `2 of 4 exercises tried`. |
| **`exercise_hint_prompt`** | First wrong submission on inline exercise | Shows yellow/amber prompt-first hint (`hints[0]`) and keeps input editable for self-correction (`Show Full Answer` available as secondary tap). |
| **`lesson_ready_to_complete`** | All inline exercises attempted | Highlights primary footer CTA **`Complete Lesson & Add N Cards to SRS`**; submitting transitions lesson badge to `Covered`. |
| **`competence_demonstrated`** | `>= 80%` linked SRS items pass multi-day FSRS threshold | Unit/lesson `CompetenceBadge` upgrades from outlined `Covered` to solid emerald `Demonstrated`. |
| **`public_ssr_preview`** | Unauthenticated visitor opens `/courses/[slug]` | Renders SSR SEO course syllabus, CEFR can-dos, and Unit 1 preview cleanly via `@qrim/client` public endpoints with `Sign in to save progress & notes` CTA. |
