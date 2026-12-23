---
id: IDEA-014
title: Open Production Writing Studio (AI-Assisted & Peer-Reviewed Essays, Journals & Roleplay)
status: parked
priority: medium
risk: medium
origin_phase: Post-v1 (Phase 3–4)
risk_factors:
  - LLM grammar/style feedback hallucinates or invents rules in Tier 0–2 low-resource languages and non-standard dialects
  - Unbounded hosted inference costs unless routed through BYOK, MCP, local Ollama, or a paid SaaS quota
  - Over-correction discourages beginners if feedback rewrites entire drafts instead of using focused, prompt-first nudges
unlock_trigger: "Core v1 study loop (SRS + Theory <-> Practice) proves retention (H4) and learners graduate beyond A1 single-sentence drills into free production"
related_features:
  - F05
  - F18
  - F19
  - F24
  - F32
  - F34
---

# IDEA-014: Open Production Writing Studio (AI-Assisted & Peer-Reviewed)

## Preserved Concept

Extend Qrim beyond recognition, Cloze, and single-sentence recall into **guided free-production writing**—combining **prompt-first corrective feedback**, bidirectional **Theory Node** links, **SRS integration**, and a dual **AI + Human Peer-Review** workflow:

1. **Theme Essay Studio (with Smart Constraints):**
   - Prompts anchored to CEFR can-do objectives (e.g., *"Reschedule an appointment by email"*, *"Describe a memorable trip"*).
   - Optional live sidebar checklist pulling **3–5 due SRS words** or a **target grammar rule** so writing directly reinforces scheduled vocabulary and active course theory.
2. **Prompt-First Feedback Linked to Theory Nodes (Not Generic Rewrites):**
   - Grounded in corrective-feedback research (`docs/research/language-learning-techniques.md` §5): highlight error spans with metalinguistic nudges linked directly to the explaining Qrim **Theory Node** (*"Check past-participle agreement → View rule"*) so learners attempt self-correction before revealing a suggested rewrite.
   - **Correction Focus Toggle:** Let learners choose a single focus (*"Grammar & verb tenses only"*, *"Naturalness & register"*, or *"Full edit"*) to avoid overwhelming beginners with red ink.
3. **Dual Review Path (Provenance-Badged AI + Peer-Correction Feed):**
   - **High-resource languages:** Optional AI review via BYOK / MCP / local Ollama / hosted quota (`IDEA-009`), always rendered with an explicit `unverified_ai` provenance badge and never claiming authoritative grading.
   - **Low-resource & dialect-sensitive languages (or native nuance):** Route the exact same draft to Qrim's **Peer-Correction Feed** (`F34`, `IDEA-007`) where native speakers annotate inline diffs and attach theory links.
4. **Closed Mistake → SRS Loop:**
   - One-click conversion of any corrected phrase or sentence into a Cloze or typed-recall card in the learner's SRS deck, plus automatic logging into the **Error Journal** (`F24`).
5. **Low-Friction Open-Production Modes (Stepping Stones to Full Essays):**
   - **3-Sentence Micro-Journal / Photo Prompt:** Describe an image or your day in 3 sentences using 3 due words from your current deck.
   - **Dictogloss (Listen/Read → Retell):** Read or listen to a short 4-sentence passage twice, hide it, reconstruct the story in your own words, and compare meaning + form against the source.
   - **Scenario / Text-Message Reply:** Short turn-based replies (*"Your landlord texted about a leaky pipe — reply politely"*), supported via author-scripted branching or AI roleplay.

## Why It Is Parked for v1

Requires a stable course Theory Graph, Error Journal, and either the BYOK/MCP AI gateway (`IDEA-009`) or active Peer-Correction community (`IDEA-007`) to deliver reliable feedback without diluting v1 focus on core SRS + Theory ↔ Practice.
