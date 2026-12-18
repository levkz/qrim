---
id: IDEA-011
title: Extensive Input Graded Reader & Pitch-Safe Listening Player
status: parked
risk: medium
origin_phase: Phase 7
risk_factors:
  - Accurate 95%/98% known-word coverage badges require reliable language-specific tokenization/lemmatization for inflected and non-whitespace scripts
  - Needs a meaningful library of licensed graded texts and time-aligned VTT audio transcripts to feel alive
  - Separate intermediate product loop from beginner/A1 course + SRS study
unlock_trigger: "Active v1 cohort completes A1-A2 modules and hits the intermediate comprehensible-input plateau"
related_features:
  - F06
  - F27
  - F28
---

# IDEA-011: Extensive Input Graded Reader & Listening Player

## Preserved Concept

From `docs/features.md` §8 (`F27`, `F28`) & `F06`:
- **Graded Reader:** Tracks learner's known lexemes/forms from `srs.cards`, renders live comprehension coverage badges (`≥98%` green extensive reading, `95–98%` yellow assisted reading, `<95%` red intensive), tap-to-gloss dictionary popups, and 1-tap `i+1` sentence mining into SRS decks.
- **Listening Player & Word-Diff Dictation:** Sentence-level A–B looping, pitch-preserving `0.5x–1.0x` playback speed, dual/L2-only transcript toggles, and listen-and-transcribe dictation exercises with word/character-level diffs.

## Why It Is Parked for v1

v1 prioritizes the core retrieval + structured grammar theory loop first; `::audio` blocks with VTT transcripts in lessons lay clean groundwork for the full player later.
