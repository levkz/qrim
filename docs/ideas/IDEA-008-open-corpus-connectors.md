---
id: IDEA-008
title: Open Corpus Connectors (Wikidata, Wiktionary, Tatoeba, Lingua Libre, Common Voice)
status: parked
risk: medium
origin_phase: Phase 3
risk_factors:
  - License compatibility edge cases across CC0, CC BY 2.0, CC BY-SA 3.0, and CC BY-SA 4.0
  - Raw crowdsourced dumps contain noisy, archaic, or B2/C2 senses that overwhelm beginner learners unless filtered
  - Background ingestion pipelines (pg-boss) add operational and storage footprint early
unlock_trigger: "Second target language or low-resource pilot course needs automated base lexeme, sentence, or native audio seeding"
related_features:
  - F35
---

# IDEA-008: Open Corpus Connectors

## Preserved Concept

Attribution-preserving batch importers (`docs/architecture.md` §5 & `docs/features.md` `F35`):
- **Wikidata Lexemes (`CC0`)** & **Wiktionary via `kaikki.org` (`CC BY-SA 3.0`):** Seed lemmas, inflected forms, IPA transcriptions, and glosses.
- **Tatoeba (`CC BY 2.0`):** Aligned bilingual example sentences linked to lexicon senses.
- **Wikimedia Lingua Libre (`CC BY-SA 4.0`)** & **Mozilla Common Voice (`CC0`):** Multi-speaker human word and sentence recordings (explicitly never scraping proprietary sites like Context Reverso).

## Why It Is Parked for v1

In v1, personal decks (`crds` YAML / CSV) and the curated Pilot French A1 Course supply clean, pedagogically vetted vocabulary directly without noisy bulk dictionary dumps.
