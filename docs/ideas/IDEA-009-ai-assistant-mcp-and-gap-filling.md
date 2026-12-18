---
id: IDEA-009
title: AI Assistant, MCP Server & Provenance-Badged Lexicon Gap-Filling
status: parked
risk: medium
origin_phase: Phase 4
risk_factors:
  - High hallucination and cross-lingual contamination risk in Tier 0-2 low-resource languages
  - BYOK setup friction for non-technical learners vs. unbounded variable inference cost if hosted
  - Distracts from making the deterministic FSRS + Theory <-> Practice loop great on its own
unlock_trigger: "Core non-AI v1 study loop proves strong learner retention (H4) and active users request MCP agent integration or RAG theory search"
related_features:
  - F13
  - F32
---

# IDEA-009: AI Assistant, MCP Server & Lexicon Gap-Filling

## Preserved Concept

From `docs/architecture.md` §16 & `docs/features.md` `F32`:
1. **MCP Server First (Zero Platform Inference Cost):** Expose Qrim's lexicon, decks, courses, and loadouts via Model Context Protocol so power users connect Claude, Gemini, or IDE agents using subscriptions they already pay for.
2. **BYOK + Local Ollama AI Gateway:** Hybrid `pgvector` + `pg_trgm` RAG over course theory and lexicon, loadout assembly from natural-language prompts, and **strictly Zod-schema-validated** interactive exercise generation streamed via SSE.
3. **Provenance-Badged Gap-Filling:** Cache AI-drafted example sentences once in the lexicon with `status: unverified_ai` + `{ model, prompt_version, timestamp }` metadata — **disabled by default for Tier 0–2 low-resource languages** until human-verified.

## Why It Is Parked for v1

Qrim's moat against *"ChatGPT + Anki"* is human-curated curriculum structure, bidirectional theory navigation, and zero-friction daily SRS execution — not another generic AI chat sidebar.
