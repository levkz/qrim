---
id: IDEA-010
title: Pronunciation Lab (IPA, Sagittal SVG, Formant Synthesis, HVPT & Pitch/DTW)
status: parked
risk: high
origin_phase: Phase 7
risk_factors:
  - High browser audio DSP/WASM engineering cost (YIN/pYIN pitch tracking, DTW alignment, formant synthesis)
  - HVPT requires >=4-6 distinct native speaker recordings per minimal-pair contrast
  - Interactive articulatory synthesis toys have low empirical learning-outcome ROI compared to core retrieval practice
unlock_trigger: "Core v1 vocabulary/grammar loop is established and phonology-heavy courses (e.g., French vowels, tonal languages) justify dedicated audio R&D"
related_features:
  - F29
  - F30
  - F31
---

# IDEA-010: Pronunciation Lab & Articulatory Subsystem

## Preserved Concept

Grounded in `docs/architecture.md` §15 & `docs/research/language-learning-techniques.md` §8:
- **Phoneme inventory pages:** Clickable per-language IPA vowel/consonant charts linked to lexicon words.
- **Interactive vowel trapezoid & parametric sagittal mouth SVG:** Programmatic vocal-tract cross-section driven by `tongue_height`, `tongue_backness`, `lip_rounding`, `velum_open`, `voicing`, `place`, and `manner`, optionally paired with WebAudio `F1/F2/F3` formant vowel synthesis.
- **High Variability Phonetic Training (HVPT):** Rapid minimal-pair identification drills across `≥4–6` distinct native speakers (high empirical transfer to perception and production).
- **Record-and-compare & low-stakes GOP hints:** Browser pitch-contour overlay (`YIN`/`pYIN` + DTW) for tone/prosody, shadowing delay controls, and optional `Allosaurus`/`wav2vec2`/`MMS` phone hints strictly presented as non-authoritative visual hints.

## Why It Is Parked for v1

In v1, standard `::audio{src="..."}` native audio playback inside lessons and cards covers essential listening/pronunciation modeling at a fraction of the complexity.
