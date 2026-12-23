# Qrim Feature Catalog

> Comprehensive catalog of Qrim's planned capabilities organized by domain, grounded in second-language acquisition evidence and linked to the delivery roadmap.

Related documents: [Product Vision](./vision.md) · [Parked Ideas & Risk Registry (`docs/ideas/`)](./ideas/README.md) · [Design System](./design-system.md) · [Screen Specs](./specs/README.md) · [Execution & Validation Plan](./plan.md) · [Evidence-Based Research](./research/language-learning-techniques.md)

**Scope mapping to [Execution Plan](./plan.md) & [Parked Ideas (`docs/ideas/`)](./ideas/README.md):**
- **v1 MVP (`P1`–`P2`)** — Mobile-ready core study loop, bidirectional `Theory ↔ Practice` split-pane, conflict-free side-by-side personal notes, loadouts, full export, and 1 pilot course.
- **Parked (`IDEA-001`..`IDEA-015`)** — Post-v1 capabilities preserved in [`docs/ideas/`](./ideas/README.md) with explicit risk factors and unlock triggers (strictly out of scope for active v1 coding runs).

---

## Feature Summary

| ID | Feature | Domain | Phase | Priority | Evidence |
|---|---|---|---|---|---|
| F01 | 4-grade flashcard & recall-first quizzes | Practice Core | MVP (P1) | P0 | High |
| F02 | Synonym- & accent-aware typing quiz | Practice Core | MVP (P1) | P0 | High |
| F03 | FSRS-6 scheduler + append-only `review_log` | Practice Core | MVP (P1) | P0 | High |
| F04 | Direction-separated scheduling & sibling burying | Practice Core | MVP (P1) | P0 | High |
| F05 | Prompt-first corrective feedback & scaffolding ladder | Practice Core | MVP (P2) | P1 | High |
| F06 | Cloze, listening, & word-diff dictation exercises | Practice Core | MVP (P2) → v1 | P1 | Med |
| F07 | Interleaved contrast sets & retention dashboard | Practice Core | v1 (P3) | P1 | Med–High |
| F08 | Easy days, backlog load balancing, & FSRS optimizer | Practice Core | v1 (P3) | P2 | High |
| F09 | Relational lexicon (lexemes, forms, senses, concepts) | Vocabulary & Lexicon | MVP (P1) | P0 | High |
| F10 | Decks, chunks/collocations, & frequency anchors | Vocabulary & Lexicon | MVP (P1–P2) | P0 | High |
| F11 | `crds` YAML & CSV import/export (`.apkg` post-P1) | Vocabulary & Lexicon | MVP (P1) → v1 | P0 | N/A |
| F12 | Course-pinned definitions & author overrides | Vocabulary & Lexicon | MVP (P2) | P1 | N/A |
| F13 | Community lexicon voting, credibility, & AI gap-fill | Vocabulary & Lexicon | v1 (P3–P4) | P1 | Med |
| F14 | Personal & shared mnemonics ("mems"), cognate flags | Vocabulary & Lexicon | v1 / Later | P2 | Low–Med |
| F15 | Typed facets & hierarchical topic taxonomy | Tags & Organization | MVP (P1) | P0 | N/A |
| F16 | Smart tags (saved queries) & faceted search UI | Tags & Organization | MVP (P1) | P0 | N/A |
| F17 | One-click, shareable Loadouts & "Today" preset | Loadouts | MVP (P1) | P0 | N/A |
| F18 | CEFR can-do course tree (covered vs demonstrated) | Courses & Theory | MVP (P2) | P0 | Med–High |
| F19 | Bidirectional theory ↔ exercise navigation & split view | Courses & Theory | MVP (P2) | P0 | High |
| F20 | Scaffolded lesson pattern & cultural notes | Courses & Theory | MVP (P2) | P1 | Med–High |
| F21 | Anchored bookmarks, highlights, & side-by-side notes | Personal Workspace | MVP (P2, `ADR-0014`) | P0 | Low–Med |
| F22 | Personal notebook chapters *(inline 3-way overlays parked in `IDEA-002`)* | Personal Workspace | MVP (P2) / Parked (`IDEA-002`) | P1 | N/A |
| F23 | "Propose upstream" PR bridge & Markdown export | Personal Workspace | Parked (`IDEA-003`) | P1 | N/A |
| F24 | Error journal with self-explanation prompts | Personal Workspace | v1 (P3) | P2 | Med |
| F25 | Layered keystroke compose mappings (`e/` → `é`) | Input & Keyboards | MVP (P1) | P0 | N/A |
| F26 | On-screen accent/script bar & transliteration | Input & Keyboards | MVP (P2) → v1 | P1 | Med |
| F27 | Reader with tap-to-gloss, coverage %, & sentence mining | Reading & Listening | Later (P7) | P1 | High |
| F28 | Listening player (loop, A–B, pitch-safe speed) & i+1 picker | Reading & Listening | Later (P7) | P2 | Med |
| F29 | Phoneme inventory, vowel trapezoid, & sagittal SVG | Pronunciation Lab | v1 / Later (P7) | P1 | Low–Med |
| F30 | HVPT minimal-pair trainer (multi-speaker community audio) | Pronunciation Lab | Later (P7) | P1 | High |
| F31 | Record-and-compare (pitch/DTW), shadowing, & GOP hint | Pronunciation Lab | Later (P7) | P2 | Med |
| F32 | MCP Server, BYOK chat agent, & schema-valid exercises | AI Assistant | v1 (P4) | P1 | N/A |
| F33 | Git-backed courses, PRs/diffs, & discussions | Community | v1 (P3) | P0 | Med |
| F34 | Per-language reputation, trust levels, & peer correction | Community | v1 (P3) | P1 | Med–High |
| F35 | Open corpus connectors (Tatoeba, Wiktionary, Lingua Libre) | Community | v1 (P3) | P1 | Med |
| F36 | Paid/free course marketplace, payouts, & ratings | Marketplace | v1 (P6) | P1 | N/A |
| F37 | Sandboxed UI/exercise, WASM language, & scheduler plugins | Plugins | v1 (P5) | P1 | N/A |
| F38 | Gentle weekly goals, competence stats, & opt-in badges | Motivation | v1 (P3) | P1 | Med |
| F39 | Offline SRS sync, full data export, i18n, & `crds` TUI client | Platform | MVP (P1) → v1 | P0 | N/A |
| F40 | First-class variety/script tags, graceful NLP fallback, CARE spaces | Low-Resource | MVP (P1) → v1 | P0 | High (ethics) |

---

## 1. Practice Core

### F01. 4-Grade Flashcard & Recall-First Quizzes
- **Summary:** Active-recall flashcards graded on the 4-point scale (`Again`, `Hard`, `Good`, `Easy`) ported from `crds`, paired with audio-prompt and cloze recall modes.
- **User Story:** As a learner, I want recall-first review sessions (typing, speaking, or self-graded flip) instead of passive multiple-choice taps so that knowledge sticks long-term.
- **Phase:** MVP (Phase 1)
- **Evidence:** High — testing effect & recall vs. recognition ([Research §2](./research/language-learning-techniques.md#2-retrieval-practice-testing-effect-desirable-difficulties-generation)).

### F02. Synonym- & Accent-Aware Typing Quiz
- **Summary:** Typed production drills auto-graded via Levenshtein similarity (`Exact` → Good, `≥0.7` → Hard, below → Again), accepting all synonyms sharing the prompted `concept` plus course-accepted forms, with `approximate` (accent-forgiving with warning) vs. `strict` modes.
- **User Story:** As a learner typing a translation for "big", I want valid synonyms (`large`, `grand`) accepted instead of being marked wrong just because the author listed only one gloss.
- **Phase:** MVP (Phase 1)
- **Evidence:** High — productive recall & immediate corrective feedback ([Research §2](./research/language-learning-techniques.md#2-retrieval-practice-testing-effect-desirable-difficulties-generation)).

### F03. FSRS-6 Scheduler & Append-Only `review_log`
- **Summary:** Default FSRS-6 spaced-repetition scheduler with configurable desired retention (e.g., 0.85–0.95) and workload preview, backed from day one by an immutable, exportable `review_log`.
- **User Story:** As a dedicated learner, I want intervals tuned by modern memory science and complete ownership of my review history without Anki's "ease hell".
- **Phase:** MVP (Phase 1)
- **Evidence:** High — spacing meta-analyses & FSRS benchmark ([Research §1](./research/language-learning-techniques.md#1-spaced-repetition-srs)).

### F04. Direction-Separated Scheduling & Sibling Burying
- **Summary:** Receptive (L2→L1), productive (L1→L2), listening, and cloze cards generated from the same `sense` track independent FSRS memory states while automatically burying siblings on the same day.
- **User Story:** As a learner, I want recognizing a word in context not to artificially inflate my scheduled interval for typing it from scratch.
- **Phase:** MVP (Phase 1)
- **Evidence:** High — transfer-appropriate processing ([Research §2](./research/language-learning-techniques.md#2-retrieval-practice-testing-effect-desirable-difficulties-generation)).

### F05. Prompt-First Corrective Feedback & Scaffolding Ladder
- **Summary:** Exercises progressively scaffold brand-new items (multiple choice → word bank → hinted typing → free typing) and respond to errors first with metalinguistic prompts or highlighted error spans before revealing the full answer.
- **User Story:** As a learner making a conjugation mistake, I want a hint ("check the past-participle agreement") so I self-correct rather than passively glancing at the answer.
- **Phase:** MVP (Phase 2)
- **Evidence:** High — corrective feedback prompts beat recasts ([Research §5](./research/language-learning-techniques.md#5-output-interaction-noticing-corrective-feedback)).

### F06. Cloze, Listening & Word-Diff Dictation Exercises
- **Summary:** Sentence-context cloze deletions, audio-prompt recall, and listen-and-transcribe dictation showing character/word-level diffs against the reference transcript.
- **User Story:** As an intermediate learner, I want to train bottom-up listening comprehension by transcribing native clips and immediately seeing which reduced words I missed.
- **Phase:** MVP (Phase 2: Cloze) → v1 (Dictation)
- **Evidence:** Moderate ([Research §7](./research/language-learning-techniques.md#7-grammar-instruction), [§9](./research/language-learning-techniques.md#9-listening)).

### F07. Interleaved Contrast Sets & Retention Dashboard
- **Summary:** After blocked initial learning, review sessions interleave author-tagged confusable contrasts (e.g., *ser/estar*, aspect pairs, tonal minimal sets), while a true-retention dashboard counters fluency illusions.
- **User Story:** As a learner confusing two past tenses, I want review drills that deliberately mix them together and show my real retention rate per skill.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate–High ([Research §3](./research/language-learning-techniques.md#3-interleaving-vs-blocking-varied-practice), [§10](./research/language-learning-techniques.md#10-motivation-habit-gamification-metacognition)).

### F08. Easy Days, Load Balancing & Per-User FSRS Optimizer
- **Summary:** Daily review caps, reduced weekend/busy-day scheduling ("Easy days"), and automated background FSRS-6 parameter fitting once a user accumulates `≥ 1,000` scheduled reviews.
- **User Story:** As a busy learner returning from travel, I want to avoid a demoralizing 800-card wall and let the scheduler adapt to my personal memory decay curve.
- **Phase:** v1 (Phase 3)
- **Evidence:** High (FSRS optimization; [Research §1](./research/language-learning-techniques.md#1-spaced-repetition-srs)).

---

## 2. Vocabulary & Lexicon

### F09. Relational Lexicon (Lexemes, Forms, Senses, Concepts)
- **Summary:** Shared community dictionary separating lemmas, inflected surface forms, distinct numbered senses, interlingual concepts (enabling exact synonym/translation grouping), multi-speaker pronunciations, and attributed examples.
- **User Story:** As a learner looking up a polysemous verb, I want separate cards and examples for each distinct meaning rather than one overloaded flashcard.
- **Phase:** MVP (Phase 1)
- **Evidence:** High — polysemy & morphological awareness ([Research §6](./research/language-learning-techniques.md#6-vocabulary-acquisition)).

### F10. Decks, Lexical Chunks & Frequency Anchors
- **Summary:** Decks act as curated collections referencing lexicon senses (plus multi-word collocation/chunk cards), tagged with corpus frequency bands so learners prioritize high-yield vocabulary first.
- **User Story:** As a beginner, I want my starter decks anchored to the top 2,000 words and common phrases so I reach usable comprehension quickly.
- **Phase:** MVP (Phase 1–2)
- **Evidence:** High — corpus coverage & lexical chunks ([Research §6](./research/language-learning-techniques.md#6-vocabulary-acquisition)).

### F11. `crds` YAML & CSV Import/Export (Anki `.apkg` Post-Phase 1)
- **Summary:** Lossless import of `crds` deck YAML files (preserving variant expansion syntax like `mang[er/ez]`, notes, and mappings) and CSV decks in Phase 1, paired with per-deck JSON/Markdown/CSV export and full-account JSON/`review_log` portability export. Binary Anki `.apkg` (SQLite + media ZIP) import follows as a dedicated post-Phase-1 slice.
- **User Story:** As an existing `crds` or spreadsheet user, I want to migrate my decks into Qrim in minutes and retain full round-trip export ownership of my cards and `review_log` history.
- **Phase:** MVP (Phase 1: `crds` YAML + CSV + full JSON/Markdown/`review_log` export) → Post-P1 (Anki `.apkg`)
- **Evidence:** N/A (adoption enabler).

### F12. Course-Pinned Definitions & Author Overrides
- **Summary:** Courses pin a lexicon revision and can override a sense's gloss, examples, or accepted answers to match pedagogical scope without altering the global lexicon.
- **User Story:** As an A1 course author, I want "prendre" to test "to take" first without confusing beginners with twelve idiomatic B2 senses from the community dictionary.
- **Phase:** MVP (Phase 2)
- **Evidence:** N/A (curriculum hygiene).
- **Open Question:** Should learners see an unobtrusive "View all community senses" toggle on course-pinned cards? *(Recommendation: Yes, collapsed behind an info link.)*

### F13. Community Lexicon Voting, Credibility & AI Gap-Filling
- **Summary:** Learners upvote/downvote example sentences and translations weighted by per-language credibility; missing examples can be drafted on-demand by AI agents with explicit `unverified_ai` badges until native speakers approve or replace them.
- **User Story:** As a learner encountering an obscure verb with no example sentences, I want an AI-drafted example immediately—clearly flagged as unverified—that community speakers can later refine or replace.
- **Phase:** v1 (Phase 3: voting/edits; Phase 4: AI gap-fill)
- **Evidence:** Moderate — crowdsourced quality & low-resource AI risks ([Research §11](./research/language-learning-techniques.md#11-community-and-social-learning), [§12](./research/language-learning-techniques.md#12-low-resource-and-minority-languages)).

### F14. Personal & Shared Mnemonics ("Mems") and Cognate Flags
- **Summary:** Private mnemonic fields on any card, optional community-shared mnemonics with upvoting (reviving classic Memrise "mems"), and plugin-driven cognate / false-friend alerts relative to the learner's L1.
- **User Story:** As a learner struggling with a stubborn abstract noun, I want to attach a personal memory hook or browse community mnemonics while being warned about deceptive false friends.
- **Phase:** MVP (personal field) → v1 / Later (shared voting & cognate plugin)
- **Evidence:** Low–Moderate for mnemonics; High for cognate speed advantage ([Research §6](./research/language-learning-techniques.md#6-vocabulary-acquisition)).

---

## 3. Tags & Organization

### F15. Typed Facets & Hierarchical Topic Taxonomy
- **Summary:** Replaces error-prone freeform LLM tags with schema-validated linguistic facets (`pos`, `gender`, `cefr`, `register`, `variety`, `script`), hierarchical `topic:*` paths, `grammar:*` links, and unrestricted `user:*` tags.
- **User Story:** As a deck curator, I want consistent part-of-speech and CEFR filters that never split into `noun` vs. `nouns` or hallucinated grammar labels.
- **Phase:** MVP (Phase 1)
- **Evidence:** N/A (architectural fix for `crds`).

### F16. Smart Tags & Faceted Search UI
- **Summary:** Saved boolean filter expressions (`due AND pos:verb AND cefr:A2`) alongside a fast multi-facet search/filter bar replacing `crds`'s clunky two-column deck/tag selector.
- **User Story:** As a learner with 15 decks, I want to search across all words by part of speech, CEFR level, or due status in one unified filter view.
- **Phase:** MVP (Phase 1)
- **Evidence:** N/A (UX improvement).

---

## 4. Loadouts

### F17. One-Click, Shareable Loadouts & "Today" Auto-Loadout
- **Summary:** Named study presets bundling deck/course sources, facet filters, quiz modes, direction, session limits, and interleaving flags—launchable in one click, shippable inside courses, and shareable via URL.
- **User Story:** As a learner with 10 minutes on the train, I want one button for "French Verbs Typing Drill" and one for "Today's Due Mix" without re-configuring filters every morning.
- **Phase:** MVP (Phase 1)
- **Evidence:** N/A (reduces friction & supports habit execution).

---

## 5. Courses & Theory

### F18. CEFR Can-Do Course Tree (Covered vs. Demonstrated)
- **Summary:** Structured unit/lesson trees tagged with CEFR (and custom community) can-do descriptors, distinguishing passively *covered* lessons from *demonstrated* competence backed by recall, writing, or speaking evidence.
- **User Story:** As a learner, I want to see what real-world tasks I can actually perform ("order food and ask about ingredients") rather than a meaningless XP bar.
- **Phase:** MVP (Phase 2)
- **Evidence:** Moderate–High ([Research §13](./research/language-learning-techniques.md#13-cefr-can-do-descriptors-as-a-backbone)).

### F19. Bidirectional Theory ↔ Exercise Navigation & Split View
- **Summary:** Concise grammar and phonology theory nodes link directly to the exercises that drill them, and every exercise exposes a "Why? / View Theory" drawer or split-pane without losing quiz state—plus "Practice this rule" from any theory page.
- **User Story:** As a learner missing a word-order question mid-quiz, I want to open the exact grammar explanation right next to my exercise, read it, and resume immediately.
- **Phase:** MVP (Phase 2)
- **Evidence:** High — explicit instruction paired with skill-specific practice ([Research §7](./research/language-learning-techniques.md#7-grammar-instruction)).

### F20. Scaffolded Lesson Pattern & Cultural Notes
- **Summary:** Recommended lesson authoring pattern combining short explicit explanation → structured input (meaning interpretation) → controlled drills → free production → SRS enrollment, enriched with dedicated cultural context blocks.
- **User Story:** As a course author for an endangered or regional language, I want cultural context and social register built directly into lessons rather than hidden in footnotes.
- **Phase:** MVP (Phase 2)
- **Evidence:** Moderate–High — Processing Instruction & Skill Acquisition Theory ([Research §7](./research/language-learning-techniques.md#7-grammar-instruction)).

---

## 6. Personal Workspace & Editor

### F21. Anchored Bookmarks, Highlights & Backlinked Notes
- **Summary:** Rich ProseMirror/TipTap-based personal notes, highlights, and bookmarks attachable to any course paragraph, exercise, theory node, or lexicon sense using resilient Web Annotation anchors and bidirectional backlinks.
- **User Story:** As a learner studying a tough grammar chapter, I want to highlight a table, attach my own mnemonic example, and jump back to it from my personal notebook later.
- **Phase:** MVP (Phase 2)
- **Evidence:** Low–Moderate in studies, high learner demand ([Research §10](./research/language-learning-techniques.md#10-motivation-habit-gamification-metacognition)).

### F22. Local Theory Overlays (3-Way Merge) & Own Chapters
- **Summary:** Learners can edit course theory locally (stored as personal overlays merged 3-way on upstream updates) and author custom markdown chapters inserted directly into their personal course outline.
- **User Story:** As a learner who finds a textbook explanation confusing, I want to rewrite the rule in my own words and add my own conjugation cheat-sheet chapter right next to Unit 4.
- **Phase:** MVP (Phase 2)
- **Evidence:** N/A (core differentiator).

### F23. "Propose Upstream" PR Bridge & Markdown Export
- **Summary:** One-click promotion of any local overlay fix into a community Change Request / Pull Request with diffs, alongside full workspace export as clean Markdown + YAML frontmatter.
- **User Story:** As a learner who fixed a typo or improved an explanation in my local notes, I want to submit that improvement back to the course repository in two clicks.
- **Phase:** v1 (Phase 3)
- **Evidence:** N/A (unifies note-taking with open-source contribution).

### F24. Error Journal & Self-Explanation Prompts
- **Summary:** Optional post-error reflection prompt ("Why did I miss this?") feeding an error journal that converts recurring mistakes into targeted cards or theory review queues.
- **User Story:** As a learner repeatedly dropping the same preposition, I want to jot down why I confused it and turn that note into a focused review item.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate — self-explanation & noticing ([Research §5](./research/language-learning-techniques.md#5-output-interaction-noticing-corrective-feedback), [§10](./research/language-learning-techniques.md#10-motivation-habit-gamification-metacognition)).

---

## 7. Input & Keyboards

### F25. Layered Keystroke Compose Mappings (`e/` → `é`)
- **Summary:** Per-language, per-course, and per-user suffix-replacement compose configs carried over from `crds`, featuring cursor-aware expansion, live trigger legend, and single-key toggle (`Ctrl+P`) across all web and TUI clients.
- **User Story:** As a user studying French or Polish on a US keyboard, I want `e/` to turn into `é` or `l/` into `ł` seamlessly without switching OS keyboard layouts.
- **Phase:** MVP (Phase 1)
- **Evidence:** N/A (proven workflow from `crds`).

### F26. On-Screen Accent/Script Bar & Transliteration Plugins
- **Summary:** Clickable character bar for touch devices and non-Latin scripts (IPA, Cyrillic, Arabic, Ge'ez), plus optional script-to-script transliteration helpers (e.g., `sr-Cyrl` ↔ `sr-Latn`).
- **User Story:** As a mobile learner practicing a non-Latin script, I want tap buttons for unfamiliar letters and optional transliteration hints while learning the orthography.
- **Phase:** MVP (Phase 2: accent bar) → v1 (transliteration plugins)
- **Evidence:** Moderate (practical necessity for multi-script languages; [Research §12](./research/language-learning-techniques.md#12-low-resource-and-minority-languages)).

---

## 8. Reading & Listening (Comprehensible Input)

### F27. Graded Reader with Tap-to-Gloss, Coverage % & Sentence Mining
- **Summary:** Interactive text reader tracking the learner's known-word vocabulary, displaying live comprehension coverage badges (`≥98%` green, `95–98%` yellow, `<95%` red), instant dictionary popups, and one-click sentence mining into SRS decks.
- **User Story:** As an intermediate learner, I want to browse community short stories filtered to `≥95%` known words so reading feels rewarding rather than a dictionary slog.
- **Phase:** Later (Phase 7)
- **Evidence:** High (coverage thresholds 95–98% & extensive reading meta-analyses; [Research §4](./research/language-learning-techniques.md#4-comprehensible-input-extensive-readinglistening-coverage-thresholds-sentence-mining)).

### F28. Listening Player & `i+1` Sentence Picker
- **Summary:** Audio/transcript player with sentence-level looping, A–B repeat, pitch-preserving `0.5x–1.0x` playback, dual/L2-only caption toggles, and `i+1` sentence mining across open corpora.
- **User Story:** As a learner working on listening fluency, I want to loop hard dialogue lines at `0.75x` speed and mine sentences containing just one unfamiliar word.
- **Phase:** Later (Phase 7)
- **Evidence:** Moderate ([Research §4](./research/language-learning-techniques.md#4-comprehensible-input-extensive-readinglistening-coverage-thresholds-sentence-mining), [§9](./research/language-learning-techniques.md#9-listening)).

---

## 9. Pronunciation Lab

### F29. Phoneme Inventory, Interactive Vowel Trapezoid & Sagittal Mouth SVG
- **Summary:** Language phonology pages featuring clickable IPA charts, an interactive vowel space, and a programmatic sagittal cross-section SVG driven by articulatory parameters (tongue height/backness, lip rounding, velum, voicing), paired with human audio and optional WebAudio formant synthesis.
- **User Story:** As a learner trying to hear and produce French `/y/` vs. `/u/`, I want to see the tongue and lip positions side-by-side and hear or explore the vowel transition interactively.
- **Phase:** v1 showcase / Later (Phase 7 full lab)
- **Evidence:** Low–Moderate for diagrams/articulatory synthesis toys ([Research §8](./research/language-learning-techniques.md#8-pronunciation)).

### F30. High Variability Phonetic Training (HVPT) Minimal-Pair Trainer
- **Summary:** Identification and discrimination drills generated from contributor-defined minimal pairs spoken by `≥ 4–6` distinct native speakers per contrast with immediate corrective feedback.
- **User Story:** As a learner who cannot distinguish two similar vowels or tones, I want rapid identification drills across many different voices so my ear generalizes beyond one speaker.
- **Phase:** Later (Phase 7)
- **Evidence:** High — HVPT synthesis & perception-to-production transfer ([Research §8](./research/language-learning-techniques.md#8-pronunciation)).

### F31. Record-and-Compare (Pitch/DTW), Shadowing & GOP Hint Plugin
- **Summary:** Record native mimicry with overlaid pitch contours (helpful for tone and intonation), adjustable shadowing delays, and optional phoneme-recognizer / Goodness-of-Pronunciation plugins surfaced strictly as low-stakes hints.
- **User Story:** As a learner practicing Mandarin tones, I want my recorded pitch curve overlaid on a native speaker's curve so I can visually spot where my third tone flattens out.
- **Phase:** Later (Phase 7)
- **Evidence:** Moderate for pitch/formant feedback; Low–Moderate for CAPT scoring ([Research §8](./research/language-learning-techniques.md#8-pronunciation)).

---

## 10. AI Assistant

### F32. MCP Server, BYOK Chat Agent & Schema-Validated Exercise Generator
- **Summary:** Official MCP server allowing external AI assistants (Claude, Gemini, local agents) to query Qrim securely, plus an in-app BYOK/Ollama chat assistant that searches courses/lexicon/theory, builds loadouts, and generates schema-validated interactive exercises with strict provenance labels.
- **User Story:** As a learner confused by a tricky sentence, I want to ask an AI assistant to search my course grammar notes, explain the contrast, and generate three cloze drills directly into a practice deck.
- **Phase:** v1 (Phase 4)
- **Evidence:** N/A (tooling/UX multiplier; must follow low-resource safety guardrails in [Research §12](./research/language-learning-techniques.md#12-low-resource-and-minority-languages)).

---

## 11. Community & Collaboration

### F33. Git-Backed Course Repos, Change Requests (PRs), Forks & Discussions
- **Summary:** Public course projects with issue trackers, unit/lesson discussions, line-by-line diffs, Change Requests (PRs), maintainer approvals, changelogs, and one-click forks.
- **User Story:** As a community contributor, I want to fork a dormant course, fix broken audio links, modernize examples, and open a pull request with clean diffs.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate ([Research §11](./research/language-learning-techniques.md#11-community-and-social-learning)).

### F34. Per-Language Reputation, Trust Levels & Peer-Correction Feed
- **Summary:** Discourse-style trust tiers earned separately per language via accepted edits and helpful reviews, powering a Lang-8/Busuu-style peer-correction feed where native speakers annotate learner sentences with inline diffs and theory links.
- **User Story:** As a learner writing short journal paragraphs in my target language, I want native speakers to correct my phrasing with inline diffs that I can convert into flashcards.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate–High — Output & corrective feedback ([Research §5](./research/language-learning-techniques.md#5-output-interaction-noticing-corrective-feedback), [§11](./research/language-learning-techniques.md#11-community-and-social-learning)).

### F35. Open Corpus Connectors (Tatoeba, Wiktionary, Wikidata, Common Voice)
- **Summary:** Attribution-preserving importers and sync pipelines for `kaikki.org` (Wiktionary), Wikidata Lexemes, Tatoeba sentences, Lingua Libre, and Mozilla Common Voice audio.
- **User Story:** As a maintainer bootstrapping a course for a less-taught language, I want to seed base lexemes and verified native word recordings from open Wikimedia/Mozilla projects automatically.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate ([Research §11](./research/language-learning-techniques.md#11-community-and-social-learning)).

---

## 12. Marketplace

### F36. Free & Paid Course / Plugin Marketplace
- **Summary:** Creators publish free, pay-what-you-want, or paid courses and plugins with unit previews, verified ratings/reviews, entitlement gating, and automated creator payouts.
- **User Story:** As an independent language teacher, I want to publish my A1–B1 course for \$25 while keeping my introductory vocabulary decks free and open-source.
- **Phase:** v1 (Phase 6)
- **Evidence:** N/A (creator sustainability model).

### Open Question: Payment Processor & Revenue Share

| Decision | Options | Trade-offs |
|---|---|---|
| **Payment & tax infrastructure** | **Merchant of Record (Paddle / Lemon Squeezy)** vs **Stripe Connect** | MoR handles global VAT/GST compliance automatically (huge burden relief for a small team) at slightly higher fees (~5%+) and tighter payout rules; Stripe Connect offers lower fees (~2.9%) and richer marketplace splits, but leaves international sales-tax compliance to Qrim/creators. |
| **Platform revenue share** | **10–15% platform fee** vs **0% + optional hosting fee** vs **tiered (e.g., 10% MoR+platform / 0% on open-licensed)** | Higher fees fund platform ops/moderation but discourage teachers vs. Gumroad/Patreon; lower fees attract top creators if SaaS hosting covers baseline infra. |

**Recommendation:** Use a **Merchant of Record (Lemon Squeezy or Paddle)** or Stripe Tax-enabled Connect depending on payout country coverage at launch, and target a **transparent creator-friendly split (e.g., 10% platform fee excluding payment processing, or 0% platform fee on CC-licensed donations)** to beat commercial aggregators.

---

## 13. Plugins & Extensibility

### F37. Exercise, Block, Language-Tool & Scheduler Plugins
- **Summary:** Four-tier extensibility ([Architecture §13](./architecture.md#13-plugin--extensibility-architecture)): declarative JSON content blocks, sandboxed iframe UI/exercise widgets, server-side WebAssembly / Extism WASM plugins (tokenizers, lemmatizers, transliterators, graders, schedulers), and custom themes.
- **User Story:** As a course creator teaching Japanese kanji stroke order or Arabic root templates, I want to embed a custom interactive exercise component directly inside lessons and SRS reviews.
- **Phase:** v1 (Phase 5; early declarative blocks / showcase widget possible in P2)
- **Evidence:** N/A (platform differentiator & low-resource enabler).

---

## 14. Motivation & Progress

### F38. Weekly Competence Goals, Gentle Streaks & Opt-In Badges
- **Summary:** Implementation-intention onboarding ("When/where will you study?"), weekly target minutes/cards, streaks with automatic grace days (no streak freezes for sale), competence-focused progress (known words, target-text coverage, CEFR can-dos), and opt-in contributor badges.
- **User Story:** As a learner who burned out on Duolingo's punitive streak notifications, I want calm weekly goals and real proof of how much of a news article I can now understand.
- **Phase:** v1 (Phase 3)
- **Evidence:** Moderate–High — Self-Determination Theory & implementation intentions ([Research §10](./research/language-learning-techniques.md#10-motivation-habit-gamification-metacognition)).

---

## 15. Platform & Cross-Cutting

### F39. Offline SRS Sync, Full Data Export, UI i18n, Themes & `crds` TUI
- **Summary:** Offline-capable web reviewing with idempotent sync, one-click export of all decks/notes/`review_log`, community-translated UI localization, user themes (carrying over `crds` theme flexibility), keyboard-first navigation shortcuts, WCAG AA accessibility, and `crds` acting as an official terminal client over the OpenAPI 3.1 REST API.
- **User Story:** As a developer who prefers terminal tools, I want to do morning vocabulary reviews inside `crds` over SSH and see my progress reflected seamlessly in the web app at lunch.
- **Phase:** MVP (Phase 1: data export, themes, keyboard nav; stretch: `crds` API client) → v1 (offline PWA sync, full UI i18n)
- **Evidence:** N/A (engineering & accessibility baseline).

---

## 16. Low-Resource & Minority Language Specifics

### F40. First-Class Variety/Script Modeling, Graceful Degradation & CARE Governance
- **Summary:** Explicit dialect/variety and script fields with NFC Unicode normalization, clean fallback to surface-form matching and human audio when no tokenizers/lemmatizers/TTS exist, strict suppression of unreviewed AI generation on Tier 0–2 languages, and community-controlled visibility (public, community-only, private) honoring Indigenous CARE data sovereignty principles.
- **User Story:** As a community elder stewarding a minority language course, I want dialect variants respected equally and culturally sensitive stories restricted to verified community members.
- **Phase:** MVP (Phase 1: variety/script/NFC) → v1 (Phase 3: CARE access controls)
- **Evidence:** High (ethical & practical requirement; [Research §12](./research/language-learning-techniques.md#12-low-resource-and-minority-languages)).

---

## Ideas Parking Lot (Unprioritized)

Ideas noted for potential exploration post-v1 without committing scope:
- Browser extension for hovering/mining words on external news or YouTube pages (à la Language Reactor).
- Moderated language-exchange tandem matching by CEFR level, timezone, and shared learning goals.
- Live community study rooms / synchronized flashcard sprints.
- Interactive Pink Trombone-style 2D vocal-tract synthesizer widget embedded as a Tier 2 showcase plugin.
- Spaced-repetition reminders via calendar/RSS/Matrix/Telegram bots.
- ActivityPub / ForgeFed federation across independent community Qrim servers.

---

## Explicit Non-Goals (For Now)

To keep Qrim focused and shippable, the following are **explicitly out of scope** through v1:
- **Punitive streak monetization, loot boxes, or XP leagues** optimized for addictive screen time rather than retention.
- **Scraping proprietary websites** (e.g., Context Reverso, commercial dictionaries, or copyrighted subtitle dumps).
- **Real-time 1:1 video/voice chat hosting or unmoderated social feeds** before community moderation infrastructure matures.
- **Native iOS/Android binaries** in early phases (rely on responsive PWA + open OpenAPI 3.1 REST API for community mobile clients until web/API stabilize).
- **Claiming LLM pronunciation/grammar scores are authoritative grades** for unsupported or accented speech.
