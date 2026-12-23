---
id: IDEA-015
title: Extended Structured Exercise Formats (Grammar Mechanics, Context Drills, Morphology & Voice Memos)
status: parked
priority: low
risk: low
origin_phase: Post-v1 Parking Lot
risk_factors:
  - Expanding exercise template schemas too early complicates course authoring, mobile touch layouts, and grading consistency before v1 recall drills are perfected
  - Some formats (e.g., real-world artifacts, morphology builders, connected-speech audio) require higher course-authoring effort per unit
  - Voice-memo self-rubrics require audio storage and optional moderation if shared to community feeds
unlock_trigger: "Pilot A1 course succeeds with core recall/Cloze drills and learners or course authors request richer deterministic variety beyond flashcards and typing"
related_features:
  - F05
  - F06
  - F07
  - F18
  - F19
  - F30
  - F34
  - F37
---

# IDEA-015: Extended Structured Exercise Formats

## Preserved Concept

A catalog of **deterministic, authorable exercise templates** (zero AI dependency, offline-friendly, safe for low-resource languages) plus low-friction speaking prompts to enrich courses and targeted practice sessions beyond flashcards, typing quizzes, and single-sentence Clozes:

### 1. Interactive Grammar & Sentence Mechanics (Deterministic)
- **Spot & Fix the Bug:** Present a realistic learner error (e.g., wrong auxiliary, agreement, or case ending); the learner taps the broken span and fixes it to train noticing and self-editing.
- **Sentence Transformation Lab:** Rewrite a base sentence under a meaningful constraint (*"Shift to past tense"*, *"Switch from casual `tu` to formal `vous`"*, *"Combine clauses with `dont`"*, *"Make it negative"*).
- **Meaning Interpretation (Processing Instruction):** Present a sentence where grammar carries real-world meaning (word order, cases, aspect, tense) and ask a comprehension check (*"Who gave the book to whom?"*, *"Is this finished or still ongoing?"*).
- **Contrast-Pair Rapid Fire ("Which One & Why?"):** Interleave notoriously confusable pairs (*savoir vs. connaître*, *passé composé vs. imparfait*, *ser vs. estar*, aspect pairs) with instant `"Why?"` theory split-pane links (`F07`).
- **Slot Insertion / Syntax Surgery:** Insert a clitic pronoun, negation (`ne…pas`), or adverb into the exact syntactic slot of an existing sentence rather than rebuilding from scrambled tiles.

### 2. Real-World Reading, Listening & Context Drills
- **Connected Cloze Story / Dialogue:** Fill 4–6 blanks across a coherent mini-dialogue or email so learners track pronouns, tense consistency, and discourse connectors across sentences.
- **Real-World Artifact Quizzes:** Present realistic snippets (train timetables, café menus, apartment ads, group chats) paired with 2–3 practical CEFR can-do questions (*"Which dish is vegetarian?"*, *"Which platform does the 14:20 train leave from?"*).
- **Register & Pragmatics Switcher:** Match or adapt phrasing to social context (*texting a friend* vs. *emailing a professor* vs. *ordering at a restaurant*).
- **Connected-Speech Dictation:** Short native audio clips with word/character diffs highlighting liaisons, contractions, and reduced syllables (`F06`).

### 3. Vocabulary Depth & Morphology
- **Collocation / Odd-One-Out:** Train natural lexical chunks (*"Which verb naturally pairs with `une décision`?"* → *prendre*, not *faire*).
- **Word-Family / Root Builder:** Derive inflected or related forms from a root + affix/meaning cue—especially effective for Semitic roots, agglutinative languages, and rich prefix/suffix systems.
- **Monolingual Definition Clues (B1+):** Prompt recall using an L2 definition or synonym clue instead of an L1 translation to reduce mental translation at intermediate levels.
- **2-Minute Ear Training (HVPT Minimal Pairs):** Rapid multi-speaker audio identification drills for tricky vowels, consonants, or tones (`F30`, `IDEA-010`).

### 4. Low-Friction Speaking Practice
- **30-Second Voice Response + Self-Rubric:** Record a short spoken answer to a theme prompt, play it back beside a native model answer with a concrete self-check rubric (*"Did I use past tense? Did I answer both parts?"*), and optionally post to the peer-correction feed (`F34`)—avoiding unreliable automated pronunciation grades.

## Why It Is Parked for v1

v1 prioritizes perfecting the core study loop (4-grade flashcards, synonym/accent-aware typing, Cloze, scaffolding ladder, and bidirectional Theory ↔ Practice). Once those formats and the Markdown/YAML directive format stabilize, these structured templates can be added incrementally as native directives or Tier 1/2 exercise plugins (`IDEA-005`).
