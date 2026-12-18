---
id: IDEA-007
title: Community Lexicon Voting, Per-Language Trust Levels & CARE Governance
status: parked
risk: medium
origin_phase: Phase 3
risk_factors:
  - Discourse-style reputation (TL0-TL3) and weighted voting queues are dead weight before multi-user contribution volume exists
  - Indigenous CARE data sovereignty controls must be co-designed with real partner communities rather than guessed upfront
  - Moderation, abuse reporting, and peer-correction feeds add ongoing operational burden
unlock_trigger: "Active multi-contributor lexicon editing volume OR first formal partnership with a minority/heritage/indigenous language community"
related_features:
  - F13
  - F34
  - F40
---

# IDEA-007: Community Lexicon Voting, Trust Levels & CARE Governance

## Preserved Concept

From `docs/architecture.md` §12 & `docs/features.md` (`F13`, `F34`, `F40`):
- **Database-native lexicon collaboration:** Field-level suggested edits, provenance logs, and up/down voting on example sentences and translations (where Git PRs would be too heavy for micro-edits).
- **Per-language scoped reputation (`TL0–TL3`):** Credibility earned separately per language (`TL0 New`, `TL1 Basic`, `TL2 Contributor`, `TL3 Steward`), plus peer-verified native-speaker badges.
- **Peer-correction feed:** Lang-8 / Busuu-style short writing prompts where native speakers annotate learner sentences with inline diffs convertible into SRS flashcards.
- **CARE data sovereignty spaces:** Community-stewarded visibility tiers (`public`, `community-only`, `private`) respecting Indigenous CARE principles (`Collective Benefit`, `Authority to Control`, `Responsibility`, `Ethics`).
- **First-class Bot Accounts:** Owner-attributed bot tokens with separate rate limits and mandatory `bot` provenance badges.

## Why It Is Parked for v1

Note that **foundational schema hygiene** (BCP-47 `variety` + `script` + Unicode `NFC` normalization and `provenance`/`license` columns on lexicon examples) is **already shipped in v1**, so adding community governance later requires zero destructive data migrations.
